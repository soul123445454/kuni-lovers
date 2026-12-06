import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { initDb, all, run } from "../lib/db.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");
const posts = JSON.parse(fs.readFileSync(path.join(root, "data", "ig-posts.json"), "utf8"));
const postByCode = new Map(posts.map((p) => [p.c, p.x || ""]));

function cleanCaption(text) {
  let t = String(text || "");
  t = t.replace(/#[^\s#]+/g, " ");
  t = t.replace(/https?:\/\/\S+/g, " ");
  t = t.replace(/\d{1,3}(?:['’.,]\d{3})+\s*₮?/g, " ");
  t = t.replace(/\d+\s?k\b/gi, " ");
  t = t.replace(/\+?\d{4}[\s-]?\d{4}/g, " ");
  t = t.replace(/2\s*салбарт\s*бэлэн\s*ирсэн/gi, " ");
  t = t.replace(/2\s*салбарт\s*бэлэн/gi, " ");
  t = t.replace(/бэлэн\s*ирсэн/gi, " ");
  t = t.replace(/\bsizes?\b/gi, " ");
  t = t.replace(/хаяг[^.|]*/gi, " ");
  t = t.replace(/[🖤🤍🩵💙❤️✨⭐️]+/g, " ");
  t = t.replace(/\s+/g, " ").trim();
  t = t.replace(/^[|·\-–—:;,.\s]+|[|·\-–—:;,.\s]+$/g, "").trim();
  return t;
}

const generic = {
  clothes: "KUNI.LOVERS-ийн шинэ коллекцийн хувцас.",
  shoes: "KUNI.LOVERS-ийн шинэ коллекцийн гутал.",
  accessories: "KUNI.LOVERS-ийн шинэ коллекцийн гоёл.",
};

await initDb();
const rows = await all("SELECT id, name, category, description, size_text FROM products");

let updated = 0;
for (const r of rows) {
  if (!r.id.startsWith("ig-")) continue;
  const code = r.id.slice(3);
  let desc = cleanCaption(postByCode.get(code));
  const norm = (s) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
  const nd = norm(desc);
  const nn = norm(r.name || "");
  if (!nd || nd === nn || (nn.length > 20 && nd.includes(nn) && nd.length < nn.length + 25)) {
    desc = generic[r.category] || generic.clothes;
  }
  let sizeText = r.size_text || "";
  if (!sizeText && r.category === "accessories") sizeText = "One size";
  if (desc !== r.description || sizeText !== r.size_text) {
    await run("UPDATE products SET description = ?, size_text = ?, updated_at = ? WHERE id = ?", [
      desc,
      sizeText,
      new Date().toISOString(),
      r.id,
    ]);
    updated++;
  }
}

console.log("updated", updated, "of", rows.length);
