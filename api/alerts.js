import { getDb, initDb } from "./_db.js";

export default async function handler(req, res) {
  await initDb();
  const db = getDb();

  // GET - list alerts
  if (req.method === "GET") {
    const { resolved, limit = 50 } = req.query;
    let sql = `SELECT * FROM alerts WHERE 1=1`;
    const args = [];
    if (resolved !== undefined) { sql += ` AND resolved = ?`; args.push(resolved === "1" ? 1 : 0); }
    sql += ` ORDER BY timestamp DESC LIMIT ?`;
    args.push(parseInt(limit));
    const result = await db.execute({ sql, args });
    return res.status(200).json({ alerts: result.rows });
  }

  // POST - create manual alert
  if (req.method === "POST") {
    const { device_id, anomaly_type, severity = "HIGH", confidence = 0.8, temperature, heart_rate, acceleration, details = "" } = req.body;
    if (!device_id || !anomaly_type) return res.status(400).json({ error: "device_id and anomaly_type required" });

    const result = await db.execute({
      sql: `INSERT INTO alerts (device_id, anomaly_type, severity, confidence, temperature, heart_rate, acceleration, details)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [device_id, anomaly_type, severity, confidence, temperature || 0, heart_rate || 0, acceleration || 0, details],
    });
    return res.status(201).json({ id: Number(result.lastInsertRowid) });
  }

  res.status(405).json({ error: "Method not allowed" });
}
