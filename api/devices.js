import { getDb, initDb } from "./_db.js";

export default async function handler(req, res) {
  await initDb();
  const db = getDb();

  if (req.method === "GET") {
    const result = await db.execute(`
      SELECT d.*,
        (SELECT COUNT(*) FROM sensor_readings sr WHERE sr.device_id = d.id) as reading_count,
        (SELECT MAX(timestamp) FROM sensor_readings sr WHERE sr.device_id = d.id) as last_seen,
        (SELECT temperature FROM sensor_readings sr WHERE sr.device_id = d.id ORDER BY timestamp DESC LIMIT 1) as last_temp,
        (SELECT heart_rate FROM sensor_readings sr WHERE sr.device_id = d.id ORDER BY timestamp DESC LIMIT 1) as last_hr,
        (SELECT COUNT(*) FROM alerts a WHERE a.device_id = d.id AND a.resolved = 0) as active_alerts
      FROM devices d
      ORDER BY d.created_at DESC
    `);
    return res.status(200).json({ devices: result.rows });
  }

  if (req.method === "POST") {
    const { id, name, owner } = req.body;
    if (!id) return res.status(400).json({ error: "id required" });
    await db.execute({
      sql: "INSERT OR REPLACE INTO devices (id, name, owner) VALUES (?, ?, ?)",
      args: [id, name || id, owner || ""],
    });
    return res.status(201).json({ ok: true });
  }

  res.status(405).json({ error: "Method not allowed" });
}
