import { getDb, initDb } from "./_db.js";
import { readFileSync } from "fs";
import { join } from "path";

const SEVERITY = {
  forced_removal: { severity: "CRITICAL", confidence: 0.95 },
  fever:          { severity: "CRITICAL", confidence: 0.92 },
  panic:          { severity: "CRITICAL", confidence: 0.90 },
  water_immersion:{ severity: "CRITICAL", confidence: 0.93 },
  unconsciousness:{ severity: "CRITICAL", confidence: 0.85 },
  external_heat:  { severity: "HIGH",     confidence: 0.85 },
  tampering:      { severity: "HIGH",     confidence: 0.88 },
  normal_removal: { severity: "LOW",      confidence: 0.85 },
};

function parseCSV(text) {
  const lines = text.trim().split("\n");
  const headers = lines[0].replace(/\r/g, "").split(",");
  return lines.slice(1).map(line => {
    const vals = line.replace(/\r/g, "").split(",");
    const obj = {};
    headers.forEach((h, i) => { obj[h.trim()] = vals[i]?.trim() || ""; });
    return obj;
  });
}

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "POST only" });

  await initDb();
  const db = getDb();

  try {
    // Read CSV from public folder
    const csvPath = join(process.cwd(), "public", "sensor_data_full.csv");
    const csv = readFileSync(csvPath, "utf8");
    const rows = parseCSV(csv);

    // Check if already seeded
    const existing = await db.execute("SELECT COUNT(*) as n FROM sensor_readings");
    if (Number(existing.rows[0].n) > 0) {
      return res.status(200).json({ message: "Already seeded", count: Number(existing.rows[0].n) });
    }

    // Upsert device
    await db.execute({
      sql: "INSERT OR IGNORE INTO devices (id, name, owner) VALUES (?, ?, ?)",
      args: ["bracelet_001", "Child Device 001", "Demo Family"],
    });

    // Batch insert readings in chunks of 100
    const CHUNK = 100;
    let inserted = 0;
    for (let i = 0; i < rows.length; i += CHUNK) {
      const chunk = rows.slice(i, i + CHUNK);
      for (const r of chunk) {
        await db.execute({
          sql: `INSERT INTO sensor_readings
                (device_id, timestamp, temperature, heart_rate, motion_steps, acceleration, water_detected, bracelet_on, anomaly_type, scenario)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          args: [
            r.device_id || "bracelet_001",
            r.timestamp,
            parseFloat(r.temperature) || 0,
            parseInt(r.heart_rate) || 0,
            parseInt(r.motion_steps) || 0,
            parseFloat(r.acceleration) || 0,
            r.water_detected === "True" ? 1 : 0,
            r.bracelet_on === "True" ? 1 : 0,
            r.anomaly_type || "",
            r.scenario || "normal",
          ],
        });
        inserted++;
      }
    }

    // Generate alerts from anomaly rows
    const anomalyRows = rows.filter(r => r.anomaly_type && r.anomaly_type !== "");
    // Group consecutive anomalies of same type
    const grouped = [];
    let last = null;
    for (const r of anomalyRows) {
      if (!last || last.anomaly_type !== r.anomaly_type) {
        grouped.push(r);
        last = r;
      }
    }

    for (const r of grouped) {
      const meta = SEVERITY[r.anomaly_type] || { severity: "HIGH", confidence: 0.80 };
      await db.execute({
        sql: `INSERT INTO alerts (device_id, anomaly_type, severity, confidence, temperature, heart_rate, acceleration, details, timestamp)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [
          r.device_id || "bracelet_001",
          r.anomaly_type,
          meta.severity,
          meta.confidence,
          parseFloat(r.temperature) || 0,
          parseInt(r.heart_rate) || 0,
          parseFloat(r.acceleration) || 0,
          `Temp: ${r.temperature}°C, HR: ${r.heart_rate}bpm, Accel: ${r.acceleration}g`,
          r.timestamp,
        ],
      });
    }

    return res.status(200).json({ ok: true, readings: inserted, alerts: grouped.length });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}
