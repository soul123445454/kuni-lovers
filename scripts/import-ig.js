import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { initDb, insertProduct, all, run } from "../lib/db.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");
const importItems = JSON.parse(fs.readFileSync(path.join(root, "data", "ig-import.json"), "utf8"));
const images = JSON.parse(fs.readFileSync(path.join(root, "data", "ig-images.json"), "utf8"));
let grid = {};
try {
  grid = JSON.parse(fs.readFileSync(path.join(root, "data", "ig-grid.json"), "utf8"));
} catch {}
for (const [code, url] of Object.entries(grid)) {
  if (!images[code]) images[code] = url;
}
const posts = JSON.parse(fs.readFileSync(path.join(root, "data", "ig-posts.json"), "utf8"));
const postByCode = new Map(posts.map((p) => [p.c, p]));

const outDir = path.join(root, "public", "images", "ig");
fs.mkdirSync(outDir, { recursive: true });

const money = (n) => Number(n).toLocaleString("en-US") + "₮";

function captionOf(code) {
  const p = postByCode.get(code);
  if (!p) return "";
  let text = p.x || "";
  text = text.replace(/\d{1,3}(?:['’.,]\d{3})+\s*₮?/g, "");
  text = text.replace(/\b\d+\s?k\b/gi, "");
  text = text.replace(/Хаяг[^.|]*/gi, "");
  text = text.replace(/\s+/g, " ").trim();
  if (text.length > 170) text = text.slice(0, 167).trimEnd() + "…";
  return text;
}

async function download(url, file) {
  if (fs.existsSync(file) && fs.statSync(file).size > 2000) return "cached";
  const res = await fetch(url, {
    headers: {
      "user-agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36",
    },
  });
  if (!res.ok) return "http " + res.status;
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length < 1000) return "too small";
  fs.writeFileSync(file, buf);
  return "ok " + buf.length;
}

await initDb();
const existing = new Set((await all("SELECT id FROM products")).map((r) => r.id));

let added = 0;
let skipped = 0;
let missing = 0;
let order = 100;

for (const it of importItems) {
  const id = "ig-" + it.c.toLowerCase();
  const file = path.join(outDir, `${it.C || it.c}.jpg`);
  const sizes = it.s || it.sizes || null;
  const sizeText =
    it.t ||
    (Array.isArray(sizes)
      ? sizes.join(", ")
      : sizes
        ? [...new Set(Object.values(sizes).flat())].join(", ")
        : "");
  const desc = captionOf(it.c) || "Instagram @kuni.lovers-д байсан бараа.";

  if (existing.has(id)) {
    await run(
      `UPDATE products SET sizes = ?, size_text = ?, colors = ?, stock = ?, updated_at = ? WHERE id = ?`,
      [
        sizes && !Array.isArray(sizes) ? JSON.stringify(sizes) : null,
        sizeText,
        JSON.stringify(it.z || []),
        sizeText ? `${sizeText} · 2 салбарт` : "2 салбарт бэлэн",
        new Date().toISOString(),
        id,
      ]
    );
    skipped++;
    continue;
  }
  const url = images[it.c];
  if (!url) {
    missing++;
    console.log("no image url:", it.c, it.n);
    continue;
  }
  const dl = await download(url, file);
  if (!dl.startsWith("ok") && dl !== "cached") {
    missing++;
    console.log("download failed:", it.c, dl);
    continue;
  }
  const post = postByCode.get(it.c);
  const badge = post && /November|December/.test(post.d || "") ? "Шинэ" : null;

  await insertProduct({
    id,
    name: it.n,
    category: it.k,
    price: money(it.p),
    old_price: null,
    badge,
    description: desc,
    sizes: sizes && !Array.isArray(sizes) ? sizes : null,
    size_text: sizeText,
    colors: it.z || [],
    availability: "2 салбарт бэлэн",
    stock: sizeText ? `${sizeText} · 2 салбарт` : "2 салбарт бэлэн",
    images: [`images/ig/${it.c}.jpg`],
    sold_out: 0,
    is_new: badge ? 1 : 0,
    sort_order: order,
  });
  order += 10;
  added++;
}

console.log(JSON.stringify({ added, skipped, missing, total: importItems.length }));

// Rebuild seed-products.json from the DB so a fresh deploy gets the same catalogue.
const rows = await all(
  `SELECT * FROM products ORDER BY sort_order ASC, created_at ASC`
);
const seed = rows.map((r) => ({
  id: r.id,
  name: r.name,
  category: r.category,
  price: r.price,
  old_price: r.old_price || null,
  badge: r.badge || null,
  description: r.description || "",
  sizes: r.sizes ? JSON.parse(r.sizes) : null,
  size_text: r.size_text || "",
  colors: r.colors ? JSON.parse(r.colors) : [],
  availability: r.availability || "",
  stock: r.stock || "",
  images: r.images ? JSON.parse(r.images) : [],
  sold_out: r.sold_out ? 1 : 0,
  is_new: r.is_new ? 1 : 0,
  sort_order: r.sort_order,
}));
fs.writeFileSync(path.join(root, "seed-products.json"), JSON.stringify(seed, null, 2), "utf8");
console.log("seed-products.json updated:", seed.length, "products");
