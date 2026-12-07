import { createClient } from "@libsql/client";

const db = createClient({
  url: process.env.TURSO_DATABASE_URL,
  authToken: process.env.TURSO_AUTH_TOKEN
});

const one = await db.execute("SELECT 1 AS ok");
console.log("connected:", one.rows[0].ok);

const tables = await db.execute("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name");
console.log("tables:", tables.rows.map((r) => r.name).join(", ") || "(none)");
