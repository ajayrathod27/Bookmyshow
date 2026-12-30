import { AsyncLocalStorage } from 'node:async_hooks';
import fs from 'node:fs';
import path from 'node:path';
import initSqlJs from 'sql.js';
import mysql from 'mysql2/promise';
import { SCHEMA_SQL, MYSQL_SCHEMA_STATEMENTS } from './schema.js';
import { config } from '../config.js';

let SQL_INSTANCE = null;

async function getSql() {
  if (!SQL_INSTANCE) {
    SQL_INSTANCE = await initSqlJs();
  }
  return SQL_INSTANCE;
}

export class Database {
  constructor(rawDb, filePath = null) {
    this.raw = rawDb;
    this.filePath = filePath;
    this.inTransaction = false;
  }

  static async open(filePath = config.dbPath) {
    const SQL = await getSql();
    let rawDb;
    if (filePath && filePath !== ':memory:' && fs.existsSync(filePath)) {
      const buffer = fs.readFileSync(filePath);
      rawDb = new SQL.Database(buffer);
    } else {
      rawDb = new SQL.Database();
    }
    const db = new Database(rawDb, filePath === ':memory:' ? null : filePath);
    await db.exec(SCHEMA_SQL);
    db.save();
    return db;
  }

  async exec(sql) {
    this.raw.exec(sql);
    if (!this.inTransaction) this.save();
  }

  async run(sql, params = []) {
    const stmt = this.raw.prepare(sql);
    try {
      stmt.bind(params);
      stmt.step();
    } finally {
      stmt.free();
    }
    const lastInsertRowid = (await this.get('SELECT last_insert_rowid() AS id'))?.id ?? null;
    const changes = this.raw.getRowsModified();
    if (!this.inTransaction) this.save();
    return { lastInsertRowid, changes };
  }

  async get(sql, params = []) {
    const stmt = this.raw.prepare(sql);
    try {
      stmt.bind(params);
      if (stmt.step()) {
        return stmt.getAsObject();
      }
      return null;
    } finally {
      stmt.free();
    }
  }

  async all(sql, params = []) {
    const stmt = this.raw.prepare(sql);
    const rows = [];
    try {
      stmt.bind(params);
      while (stmt.step()) {
        rows.push(stmt.getAsObject());
      }
      return rows;
    } finally {
      stmt.free();
    }
  }

  async transaction(fn) {
    if (this.inTransaction) {
      return await fn(this);
    }
    this.inTransaction = true;
    this.raw.exec('BEGIN TRANSACTION;');
    try {
      const result = await fn(this);
      this.raw.exec('COMMIT;');
      this.inTransaction = false;
      this.save();
      return result;
    } catch (err) {
      try {
        this.raw.exec('ROLLBACK;');
      } catch {
        // Ignore rollback failure if SQLite already rolled back
      }
      this.inTransaction = false;
      throw err;
    }
  }

  save() {
    if (!this.filePath) return;
    const dir = path.dirname(this.filePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    const data = this.raw.export();
    fs.writeFileSync(this.filePath, Buffer.from(data));
  }

  async close() {
    this.save();
    this.raw.close();
  }
}

export class MySqlDatabase {
  constructor(pool, dbName) {
    this.pool = pool;
    this.dbName = dbName;
    this.txStorage = new AsyncLocalStorage();
  }

  static async open({
    host = config.dbHost,
    port = config.dbPort,
    user = config.dbUser,
    password = config.dbPassword,
    database = config.dbName,
  } = {}) {
    if (!/^[a-zA-Z0-9_]+$/.test(database)) {
      throw new Error(`Invalid MySQL database name: ${database}`);
    }

    // 1. Connect without specifying database and ensure BookmyshowDB exists
    const adminConn = await mysql.createConnection({
      host,
      port,
      user,
      password,
    });
    try {
      await adminConn.query(
        `CREATE DATABASE IF NOT EXISTS \`${database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
      );
    } finally {
      await adminConn.end();
    }

    // 2. Create connection pool targeting BookmyshowDB
    const pool = mysql.createPool({
      host,
      port,
      user,
      password,
      database,
      waitForConnections: true,
      connectionLimit: 10,
      queueLimit: 0,
      decimalNumbers: true,
    });

    const db = new MySqlDatabase(pool, database);

    // 3. Create tables & indexes if they do not exist
    for (const statement of MYSQL_SCHEMA_STATEMENTS) {
      await db.exec(statement);
    }

    return db;
  }

  getExecutor() {
    return this.txStorage.getStore() || this.pool;
  }

  async exec(sql) {
    const conn = this.getExecutor();
    await conn.query(sql);
  }

  async run(sql, params = []) {
    const conn = this.getExecutor();
    const [result] = await conn.execute(sql, params);
    return {
      lastInsertRowid: result.insertId ?? null,
      changes: result.affectedRows ?? 0,
    };
  }

  async get(sql, params = []) {
    const conn = this.getExecutor();
    const [rows] = await conn.execute(sql, params);
    return rows.length > 0 ? rows[0] : null;
  }

  async all(sql, params = []) {
    const conn = this.getExecutor();
    const [rows] = await conn.execute(sql, params);
    return rows;
  }

  async transaction(fn) {
    const activeConn = this.txStorage.getStore();
    if (activeConn) {
      return await fn(this);
    }
    const conn = await this.pool.getConnection();
    await conn.beginTransaction();
    try {
      const result = await this.txStorage.run(conn, () => fn(this));
      await conn.commit();
      return result;
    } catch (err) {
      try {
        await conn.rollback();
      } catch {
        // Ignore rollback failure
      }
      throw err;
    } finally {
      conn.release();
    }
  }

  async close() {
    await this.pool.end();
  }
}

export async function openDatabase() {
  if (config.dbClient === 'sqlite') {
    return Database.open(config.dbPath);
  }
  return MySqlDatabase.open({
    host: config.dbHost,
    port: config.dbPort,
    user: config.dbUser,
    password: config.dbPassword,
    database: config.dbName,
  });
}

/**
 * Release any expired seat locks and mark abandoned pending bookings as EXPIRED.
 */
export async function releaseExpiredLocks(db, nowIso = new Date().toISOString()) {
  return db.transaction(async () => {
    const expiredBookings = await db.all(
      `SELECT id, user_id FROM bookings WHERE status = 'PENDING' AND lock_expiry IS NOT NULL AND lock_expiry < ?`,
      [nowIso]
    );

    if (expiredBookings.length > 0) {
      for (const b of expiredBookings) {
        await db.run(
          `UPDATE bookings SET status = 'EXPIRED', updated_at = ? WHERE id = ?`,
          [nowIso, b.id]
        );
        await db.run(
          `INSERT INTO audit_logs (entity_type, entity_id, action, actor_user_id, metadata_json, timezone, created_at)
           VALUES ('BOOKING', ?, 'LOCK_EXPIRED', ?, NULL, ?, ?)`,
          [String(b.id), b.user_id, config.timezone, nowIso]
        );
      }
    }

    const released = await db.run(
      `UPDATE show_seats
       SET status = 'AVAILABLE', locked_by_user_id = NULL, lock_expiry = NULL
       WHERE status = 'LOCKED' AND lock_expiry IS NOT NULL AND lock_expiry < ?`,
      [nowIso]
    );

    return { expiredBookings: expiredBookings.length, releasedSeats: released.changes };
  });
}
