import { config } from './config.js';
import { openDatabase, releaseExpiredLocks } from './db/database.js';
import { seedDatabase } from './db/seedData.js';
import { createApp } from './app.js';

async function start() {
  const db = await openDatabase();
  const dbLabel =
    config.dbClient === 'sqlite'
      ? `SQLite (${config.dbPath})`
      : `MySQL (${config.dbUser}@${config.dbHost}:${config.dbPort}/${config.dbName})`;
  console.log(`Connected to database: ${dbLabel}`);

  const seedResult = await seedDatabase(db);
  if (seedResult.seeded) {
    console.log('Seeded database with sample data:', seedResult);
  }

  const app = createApp(db);

  // Periodically release expired seat locks every 30 seconds
  const reaper = setInterval(() => {
    releaseExpiredLocks(db).catch((err) => {
      console.error('Lock reaper error:', err.message);
    });
  }, 30_000);
  reaper.unref();

  const server = app.listen(config.port, () => {
    console.log(`CinePulse API running on http://localhost:${config.port}`);
  });

  const shutdown = () => {
    clearInterval(reaper);
    server.close(async () => {
      await db.close();
      process.exit(0);
    });
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

start().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
