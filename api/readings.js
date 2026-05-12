import { getDb, initDb } from "./_db.js";

export default async function handler(req, res) {
  if (req.method !== "GET") return res.status(405).json({ error: "GET only" });
  await initDb();
  const db = getDb();

  const { device_id, limit = 100, offset = 0, anomaly_only, from, to } = req.query;

  let sql = `SELECT * FROM sensor_readings WHERE 1=1`;
  const args = [];

  if (device_id) { sql += ` AND device_id = ?`; args.push(device_id); }
  if (anomaly_only === "1") { sql += ` AND anomaly_type != '' AND anomaly_type IS NOT NULL`; }
  if (from) { sql += ` AND timestamp >= ?`; args.push(from); }
  if (to)   { sql += ` AND timestamp <= ?`; args.push(to); }

  sql += ` ORDER BY timestamp DESC LIMIT ? OFFSET ?`;
  args.push(parseInt(limit), parseInt(offset));

  const result = await db.execute({ sql, args });

  // Also get chart data — last 60 readings ordered ASC for trend
  let chartSql = `SELECT timestamp, temperature, heart_rate, motion_steps, acceleration FROM sensor_readings WHERE 1=1`;
  const chartArgs = [];
  if (device_id) { chartSql += ` AND device_id = ?`; chartArgs.push(device_id); }
  chartSql += ` ORDER BY timestamp DESC LIMIT 60`;

  const chartResult = await db.execute({ sql: chartSql, args: chartArgs });

  res.status(200).json({
    readings: result.rows,
    chart: chartResult.rows.reverse(),
    count: result.rows.length,
  });
}
