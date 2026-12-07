import { run, all } from "../lib/db.js";

const id = process.argv[2];
if (!id) {
  console.error("usage: node scripts/delete-order.mjs <order-id>");
  process.exit(1);
}

await run("DELETE FROM orders WHERE id = ?", [id]);
const left = await all("SELECT id FROM orders");
console.log("deleted", id, "| remaining orders:", left.length);
