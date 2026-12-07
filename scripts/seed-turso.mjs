// One-off: create schema + seed 96 products + owner on the remote Turso database.
// Usage (PowerShell):
//   $env:TURSO_DATABASE_URL="libsql://..."; $env:TURSO_AUTH_TOKEN="...";
//   $env:OWNER_EMAIL="admin@kuni.mn"; $env:OWNER_PASSWORD="...";
//   node scripts/seed-turso.mjs
import { initDb, get, all } from "../lib/db.js";

await initDb();

const products = await get("SELECT COUNT(*) AS c FROM products");
const users = await all("SELECT email, role FROM users");
const orders = await get("SELECT COUNT(*) AS c FROM orders");

console.log("products:", products.c);
console.log("users:", users.map((u) => u.email + "(" + u.role + ")").join(", "));
console.log("orders:", orders.c);
