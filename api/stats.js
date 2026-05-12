import { getDb, initDb } from "./_db.js";

export default async function handler(req, res) {
  if (req.method !== "GET") return res.status(405).json({ error: "GET only" });
  await initDb();
  const db = getDb();

  const [devices, total, anomalies, alerts, avgHr, avgTemp] = await Promise.all([
    db.execute("SELECT COUNT(*) as n FROM devices"),
    db.execute("SELECT COUNT(*) as n FROM sensor_readings"),
    db.execute("SELECT COUNT(*) as n FROM sensor_readings WHERE anomaly_type != '' AND anomaly_type IS NOT NULL"),
    db.execute("SELECT COUNT(*) as n FROM alerts WHERE resolved = 0"),
    db.execute("SELECT AVG(heart_rate) as v FROM sensor_readings WHERE heart_rate > 0"),
    db.execute("SELECT AVG(temperature) as v FROM sensor_readings WHERE temperature > 0"),
  ]);

  const anomalyBreakdown = await db.execute(`
    SELECT anomaly_type, COUNT(*) as count
    FROM sensor_readings
    WHERE anomaly_type != '' AND anomaly_type IS NOT NULL
    GROUP BY anomaly_type
    ORDER BY count DESC
  `);

  res.status(200).json({
    devices:    Number(devices.rows[0].n),
    total:      Number(total.rows[0].n),
    anomalies:  Number(anomalies.rows[0].n),
    alerts:     Number(alerts.rows[0].n),
    avg_hr:     Math.round(Number(avgHr.rows[0].v) || 0),
    avg_temp:   (Number(avgTemp.rows[0].v) || 0).toFixed(1),
    breakdown:  anomalyBreakdown.rows,
  });
}
