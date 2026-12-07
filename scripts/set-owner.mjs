// Usage:
//   node scripts/set-owner.mjs <email> <password>
// Updates the owner account email + password (works against local or Turso DB,
// depending on TURSO_DATABASE_URL / TURSO_AUTH_TOKEN in the environment).
import bcrypt from "bcryptjs";
import { all, run } from "../lib/db.js";

const email = String(process.argv[2] || "").trim().toLowerCase();
const password = String(process.argv[3] || "");

if (!email || !password) {
  console.error("usage: node scripts/set-owner.mjs <email> <password>");
  process.exit(1);
}

const owners = await all("SELECT id, email FROM users WHERE role = 'owner'");
if (!owners.length) {
  console.error("no owner account found");
  process.exit(1);
}

const hash = await bcrypt.hash(password, 10);
for (const owner of owners) {
  await run("UPDATE users SET email = ?, password_hash = ? WHERE id = ?", [email, hash, owner.id]);
  console.log("owner updated:", owner.email, "->", email);
}
