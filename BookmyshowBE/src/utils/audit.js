import { config } from '../config.js';

export async function logAudit(db, { entityType, entityId, action, actorUserId = null, metadata = null }) {
  await db.run(
    `INSERT INTO audit_logs (entity_type, entity_id, action, actor_user_id, metadata_json, timezone, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      entityType,
      String(entityId),
      action,
      actorUserId,
      metadata ? JSON.stringify(metadata) : null,
      config.timezone,
      new Date().toISOString(),
    ]
  );
}
