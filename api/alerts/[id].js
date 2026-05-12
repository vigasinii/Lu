import { getDb, initDb } from "./_db.js";

export default async function handler(req, res) {
  await initDb();
  const db = getDb();
  const { id } = req.query;

  if (req.method === "PATCH") {
    const { resolved } = req.body;
    await db.execute({
      sql: "UPDATE alerts SET resolved = ? WHERE id = ?",
      args: [resolved ? 1 : 0, id],
    });
    return res.status(200).json({ ok: true });
  }

  if (req.method === "DELETE") {
    await db.execute({ sql: "DELETE FROM alerts WHERE id = ?", args: [id] });
    return res.status(200).json({ ok: true });
  }

  res.status(405).json({ error: "Method not allowed" });
}
