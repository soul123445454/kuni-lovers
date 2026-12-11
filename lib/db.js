import { createClient } from "@libsql/client";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import bcrypt from "bcryptjs";

const DATA_DIR = path.resolve("data");
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });

const url = process.env.TURSO_DATABASE_URL || "file:data/kuni.db";
const authToken = process.env.TURSO_AUTH_TOKEN || undefined;

export const db = createClient({ url, authToken });

export const uid = () => crypto.randomUUID();
export const now = () => new Date().toISOString();

export async function all(sql, args = []) {
  const rs = await db.execute({ sql, args });
  return rs.rows;
}

export async function get(sql, args = []) {
  const rows = await all(sql, args);
  return rows[0] || null;
}

export async function run(sql, args = []) {
  return db.execute({ sql, args });
}

async function table(name, ddl) {
  await db.execute(ddl);
}

export async function initDb() {
  await table("users", `CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    email TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'admin',
    created_at TEXT NOT NULL
  )`);

  await table("invites", `CREATE TABLE IF NOT EXISTS invites (
    token TEXT PRIMARY KEY,
    email TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'admin',
    created_by TEXT,
    expires_at TEXT NOT NULL,
    used_at TEXT
  )`);

  await table("products", `CREATE TABLE IF NOT EXISTS products (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'clothes',
    price TEXT NOT NULL,
    old_price TEXT,
    badge TEXT,
    description TEXT,
    sizes TEXT,
    size_text TEXT,
    colors TEXT,
    availability TEXT,
    stock TEXT,
    images TEXT,
    sold_out INTEGER NOT NULL DEFAULT 0,
    is_new INTEGER NOT NULL DEFAULT 0,
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`);

  await table("orders", `CREATE TABLE IF NOT EXISTS orders (
    id TEXT PRIMARY KEY,
    product_id TEXT,
    product_name TEXT,
    amount INTEGER NOT NULL,
    size TEXT,
    color TEXT,
    customer_name TEXT,
    phone TEXT,
    email TEXT,
    method TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    qpay_invoice_id TEXT,
    qpay_qr TEXT,
    qpay_urls TEXT,
    note TEXT,
    created_at TEXT NOT NULL,
    paid_at TEXT
  )`);

  await table("settings", `CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT
  )`);

  await table("media", `CREATE TABLE IF NOT EXISTS media (
    id TEXT PRIMARY KEY,
    mime TEXT NOT NULL,
    data TEXT NOT NULL,
    created_at TEXT NOT NULL
  )`);

  // default settings
  const defaults = {
    bank_name: process.env.BANK_NAME || "Худалдаа хөгжлийн банк",
    bank_account: process.env.BANK_ACCOUNT || "MN710004000800001234",
    bank_holder: process.env.BANK_HOLDER || "KUNI.LOVERS",
    bank_note: process.env.BANK_NOTE || "Гүйлгээний утганд захиалгын дугаараа бичнэ үү.",
    delivery_note:
      process.env.DELIVERY_NOTE ||
      "Хүргэлт 24–72 цагийн дотор. Захиалгаар 9 хоногт ирнэ.",
    site_phone: process.env.SITE_PHONE || "",
    site_instagram: "https://www.instagram.com/kuni.lovers/",
    site_address: "Салбар 1 · 3,4-р хороолол, Гурванбилэг их дэлгүүр, 2 давхар\nСалбар 2 · Peace Mall их дэлгүүрийн замын эсрэг талд, “Kuni online store”"
  };
  for (const [k, v] of Object.entries(defaults)) {
    await run(`INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO NOTHING`, [k, v]);
  }

  // first owner
  const userCount = await get(`SELECT COUNT(*) AS c FROM users`);
  if (!userCount || Number(userCount.c) === 0) {
    const email = (process.env.OWNER_EMAIL || "owner@kuni.lovers").toLowerCase();
    const password = process.env.OWNER_PASSWORD || "kuni-owner-2026";
    const hash = await bcrypt.hash(password, 10);
    await run(
      `INSERT INTO users (id, email, name, password_hash, role, created_at) VALUES (?, ?, ?, ?, 'owner', ?)`,
      [uid(), email, process.env.OWNER_NAME || "KUNI Owner", hash, now()]
    );
    console.log(`[setup] owner created: ${email}`);
    if (!process.env.OWNER_PASSWORD) {
      console.log(`[setup] temporary password: ${password}  (change it in Admin → Тохиргоо)`);
    }
  }

  // first products
  const pCount = await get(`SELECT COUNT(*) AS c FROM products`);
  if (!pCount || Number(pCount.c) === 0) {
    const seedFile = path.resolve("seed-products.json");
    if (fs.existsSync(seedFile)) {
      const items = JSON.parse(fs.readFileSync(seedFile, "utf8"));
      for (const p of items) {
        await insertProduct(p);
      }
      console.log(`[setup] seeded ${items.length} products`);
    }
  }
}

export async function insertProduct(p) {
  const id = p.id || uid();
  const t = now();
  await run(
    `INSERT INTO products
      (id, name, category, price, old_price, badge, description, sizes, size_text,
       colors, availability, stock, images, sold_out, is_new, sort_order, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      p.name || "",
      p.category || "clothes",
      p.price || "",
      p.old_price || null,
      p.badge || null,
      p.description || "",
      p.sizes ? JSON.stringify(p.sizes) : null,
      p.size_text || "",
      JSON.stringify(p.colors || []),
      p.availability || "",
      p.stock || "",
      JSON.stringify(p.images || []),
      p.sold_out ? 1 : 0,
      p.is_new ? 1 : 0,
      Number(p.sort_order || 0),
      t,
      t
    ]
  );
  return id;
}

export function rowToProduct(r) {
  if (!r) return null;
  const parse = (v, fallback) => {
    if (!v) return fallback;
    try {
      return JSON.parse(v);
    } catch {
      return fallback;
    }
  };
  return {
    id: r.id,
    name: r.name,
    category: r.category,
    price: r.price,
    oldPrice: r.old_price || null,
    badge: r.badge || null,
    description: r.description || "",
    sizes: parse(r.sizes, null),
    sizeText: r.size_text || "",
    colors: parse(r.colors, []),
    availability: r.availability || "",
    stock: r.stock || "",
    images: parse(r.images, []),
    soldOut: !!r.sold_out,
    isNew: !!r.is_new,
    sortOrder: Number(r.sort_order || 0),
    createdAt: r.created_at,
    updatedAt: r.updated_at
  };
}

export async function getSettings() {
  const rows = await all(`SELECT key, value FROM settings`);
  const out = {};
  for (const r of rows) out[r.key] = r.value;
  return out;
}
