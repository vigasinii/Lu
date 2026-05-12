import { createClient } from "@libsql/client";

let _client = null;

export function getDb() {
  if (_client) return _client;
  _client = createClient({
    url: process.env.TURSO_URL || "file:./lunavii.db",
    authToken: process.env.TURSO_AUTH_TOKEN,
  });
  return _client;
}

export async function initDb() {
  const db = getDb();

  await db.execute(`
    CREATE TABLE IF NOT EXISTS devices (
      id          TEXT PRIMARY KEY,
      name        TEXT NOT NULL DEFAULT '',
      owner       TEXT NOT NULL DEFAULT '',
      created_at  TEXT NOT NULL DEFAULT (datetime('now'))
    )
  `);

  await db.execute(`
    CREATE TABLE IF NOT EXISTS sensor_readings (
      id            INTEGER PRIMARY KEY AUTOINCREMENT,
      device_id     TEXT NOT NULL,
      timestamp     TEXT NOT NULL,
      temperature   REAL,
      heart_rate    INTEGER,
      motion_steps  INTEGER,
      acceleration  REAL,
      water_detected INTEGER DEFAULT 0,
      bracelet_on   INTEGER DEFAULT 1,
      anomaly_type  TEXT DEFAULT '',
      scenario      TEXT DEFAULT 'normal',
      created_at    TEXT NOT NULL DEFAULT (datetime('now'))
    )
  `);

  await db.execute(`
    CREATE TABLE IF NOT EXISTS alerts (
      id            INTEGER PRIMARY KEY AUTOINCREMENT,
      device_id     TEXT NOT NULL,
      anomaly_type  TEXT NOT NULL,
      severity      TEXT NOT NULL DEFAULT 'HIGH',
      confidence    REAL DEFAULT 0,
      temperature   REAL,
      heart_rate    INTEGER,
      acceleration  REAL,
      details       TEXT DEFAULT '',
      resolved      INTEGER DEFAULT 0,
      timestamp     TEXT NOT NULL DEFAULT (datetime('now'))
    )
  `);

  // Indexes for fast queries
  await db.execute(`CREATE INDEX IF NOT EXISTS idx_readings_device ON sensor_readings(device_id)`);
  await db.execute(`CREATE INDEX IF NOT EXISTS idx_readings_ts ON sensor_readings(timestamp)`);
  await db.execute(`CREATE INDEX IF NOT EXISTS idx_readings_anomaly ON sensor_readings(anomaly_type)`);
  await db.execute(`CREATE INDEX IF NOT EXISTS idx_alerts_device ON alerts(device_id)`);
  await db.execute(`CREATE INDEX IF NOT EXISTS idx_alerts_resolved ON alerts(resolved)`);
}
