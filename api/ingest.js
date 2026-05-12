import { getDb, initDb } from "./_db.js";

const SEVERITY = {
  forced_removal:  { severity: "CRITICAL", confidence: 0.95 },
  fever:           { severity: "CRITICAL", confidence: 0.92 },
  panic:           { severity: "CRITICAL", confidence: 0.90 },
  water_immersion: { severity: "CRITICAL", confidence: 0.93 },
  unconsciousness: { severity: "CRITICAL", confidence: 0.85 },
  external_heat:   { severity: "HIGH",     confidence: 0.85 },
  tampering:       { severity: "HIGH",     confidence: 0.88 },
};

function detectAnomaly(r) {
  const { temperature: t, heart_rate: hr, acceleration: a, motion_steps: m, water_detected: w, bracelet_on: on_ } = r;

  if (!on_ && a > 6.0 && t < 30) return "forced_removal";
  if (t > 38.5) return "fever";
  if (t > 42.0) return "external_heat";
  if (hr > 140 && a > 4.0) return "panic";
  if (w && t < 30 && m > 80) return "water_immersion";
  if (m < 5 && hr < 50 && hr > 0) return "unconsciousness";
  return null;
}

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "POST only" });
  await initDb();
  const db = getDb();

  const { device_id, temperature, heart_rate, motion_steps, acceleration, water_detected, bracelet_on } = req.body;
  if (!device_id) return res.status(400).json({ error: "device_id required" });

  const timestamp = new Date().toISOString().replace("T", " ").slice(0, 19);
  const reading = {
    device_id, temperature: parseFloat(temperature) || 0,
    heart_rate: parseInt(heart_rate) || 0,
    motion_steps: parseInt(motion_steps) || 0,
    acceleration: parseFloat(acceleration) || 0,
    water_detected: water_detected ? 1 : 0,
    bracelet_on: bracelet_on !== false ? 1 : 0,
  };

  const anomaly_type = detectAnomaly({ ...reading, water_detected: !!water_detected, bracelet_on: bracelet_on !== false });

  await db.execute({
    sql: `INSERT INTO sensor_readings (device_id, timestamp, temperature, heart_rate, motion_steps, acceleration, water_detected, bracelet_on, anomaly_type, scenario)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    args: [device_id, timestamp, reading.temperature, reading.heart_rate, reading.motion_steps, reading.acceleration, reading.water_detected, reading.bracelet_on, anomaly_type || "", anomaly_type ? "anomaly" : "normal"],
  });

  let alert = null;
  if (anomaly_type) {
    const meta = SEVERITY[anomaly_type] || { severity: "HIGH", confidence: 0.80 };
    const alertResult = await db.execute({
      sql: `INSERT INTO alerts (device_id, anomaly_type, severity, confidence, temperature, heart_rate, acceleration, details, timestamp)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [device_id, anomaly_type, meta.severity, meta.confidence, reading.temperature, reading.heart_rate, reading.acceleration,
        `Temp: ${reading.temperature}°C, HR: ${reading.heart_rate}bpm, Accel: ${reading.acceleration}g`, timestamp],
    });
    alert = { id: Number(alertResult.lastInsertRowid), anomaly_type, ...meta };
  }

  return res.status(201).json({ ok: true, timestamp, anomaly_type, alert });
}
