import "dotenv/config";
import express from "express";
import cookieParser from "cookie-parser";
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import {
  initDb,
  all,
  get,
  run,
  uid,
  now,
  insertProduct,
  rowToProduct,
  getSettings
} from "./lib/db.js";
import {
  hashPassword,
  verifyPassword,
  setSession,
  clearSession,
  readSession,
  requireAuth,
  requireOwner,
  makeInviteToken
} from "./lib/auth.js";
import { isQpayConfigured, createInvoice, checkPayment } from "./lib/qpay.js";
import { sendInvite, mailConfigured } from "./lib/mailer.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = Number(process.env.PORT || 3000);

app.set("trust proxy", 1);
app.use(express.json({ limit: "14mb" }));
app.use(cookieParser());

app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("X-Frame-Options", "SAMEORIGIN");
  next();
});

app.use(["/admin", "/admin.html"], (_req, res, next) => {
  res.setHeader("X-Robots-Tag", "noindex, nofollow");
  next();
});

app.use(
  express.static(path.join(__dirname, "public"), {
    index: false,
    maxAge: "1h",
    setHeaders(res, file) {
      if (file.endsWith(".html")) res.setHeader("Cache-Control", "no-cache");
    }
  })
);

const h = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

function baseUrl(req) {
  return (process.env.PUBLIC_BASE_URL || `${req.protocol}://${req.get("host")}`).replace(/\/+$/, "");
}

function moneyToNumber(v) {
  return Number(String(v || "").replace(/[^\d]/g, "")) || 0;
}

function publicProduct(p) {
  return {
    id: p.id,
    name: p.name,
    category: p.category,
    price: p.price,
    oldPrice: p.oldPrice,
    badge: p.badge,
    description: p.description,
    sizes: p.sizes,
    sizeText: p.sizeText,
    colors: p.colors,
    availability: p.availability,
    stock: p.stock,
    images: p.images,
    soldOut: p.soldOut,
    isNew: p.isNew,
    sortOrder: p.sortOrder
  };
}

function cleanProduct(body = {}) {
  const name = String(body.name || "").trim();
  const price = String(body.price || "").trim();
  if (!name) throw httpError(400, "Барааны нэр шаардлагатай");
  if (!price) throw httpError(400, "Үнэ шаардлагатай");

  const category = ["shoes", "clothes", "accessories"].includes(body.category)
    ? body.category
    : "clothes";

  let images = Array.isArray(body.images) ? body.images : [];
  images = images
    .filter((x) => typeof x === "string" && x.length > 0)
    .slice(0, 8)
    .map((x) => String(x).slice(0, 600))
    .filter((x) => /^(https?:\/\/|\/|images\/)/.test(x));

  let sizes = body.sizes;
  if (Array.isArray(sizes)) {
    sizes = sizes.map((s) => String(s).slice(0, 20)).filter(Boolean).slice(0, 30);
    if (!sizes.length) sizes = null;
  } else if (sizes && typeof sizes === "object") {
    const out = {};
    for (const [color, arr] of Object.entries(sizes)) {
      if (Array.isArray(arr)) out[String(color).slice(0, 40)] = arr.map((s) => String(s).slice(0, 20)).slice(0, 30);
    }
    sizes = Object.keys(out).length ? out : null;
  } else {
    sizes = null;
  }

  const colors = Array.isArray(body.colors)
    ? body.colors.map((c) => String(c).trim()).filter(Boolean).slice(0, 12)
    : [];

  return {
    name,
    category,
    price,
    old_price: body.oldPrice ? String(body.oldPrice).trim() : null,
    badge: body.badge ? String(body.badge).trim().slice(0, 30) : null,
    description: String(body.description || "").slice(0, 4000),
    sizes,
    size_text: String(body.sizeText || "").slice(0, 300),
    colors,
    availability: String(body.availability || "").slice(0, 300),
    stock: String(body.stock || "").slice(0, 300),
    images,
    sold_out: body.soldOut ? 1 : 0,
    is_new: body.isNew ? 1 : 0,
    sort_order: Number(body.sortOrder || 0)
  };
}

function httpError(status, message) {
  const e = new Error(message);
  e.status = status;
  return e;
}

// ------------------------------------------------------------------
// public
// ------------------------------------------------------------------

app.get("/api/health", (_req, res) => res.json({ ok: true }));

app.get(
  "/api/site",
  h(async (_req, res) => {
    const settings = await getSettings();
    const users = await get(`SELECT COUNT(*) AS c FROM users`);
    res.json({
      needsSetup: Number(users?.c || 0) === 0,
      qpayEnabled: isQpayConfigured(),
      mailEnabled: mailConfigured(),
      bank: {
        name: settings.bank_name || "",
        account: settings.bank_account || "",
        holder: settings.bank_holder || "",
        note: settings.bank_note || ""
      },
      site: {
        phone: settings.site_phone || "",
        instagram: settings.site_instagram || "https://www.instagram.com/kuni.lovers/",
        address: settings.site_address || "",
        deliveryNote: settings.delivery_note || ""
      }
    });
  })
);

app.get(
  "/api/products",
  h(async (_req, res) => {
    const rows = await all(`SELECT * FROM products ORDER BY sort_order ASC, created_at ASC`);
    res.json(rows.map((r) => publicProduct(rowToProduct(r))));
  })
);

app.get(
  "/api/products/:id",
  h(async (req, res) => {
    const row = await get(`SELECT * FROM products WHERE id = ?`, [req.params.id]);
    if (!row) throw httpError(404, "Бараа олдсонгүй");
    res.json(publicProduct(rowToProduct(row)));
  })
);

// images uploaded from the admin panel are stored in the database so they
// survive restarts and deploys (works together with Turso in production)
app.get(
  "/media/:id",
  h(async (req, res) => {
    const row = await get(`SELECT mime, data FROM media WHERE id = ?`, [req.params.id]);
    if (!row) throw httpError(404, "Зураг олдсонгүй");
    res.setHeader("Content-Type", row.mime || "image/jpeg");
    res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
    res.send(Buffer.from(row.data, "base64"));
  })
);

async function createOrder(req, { method, product, amount, payment, id = uid() }) {
  const body = req.body || {};
  const customerName = String(body.customerName || "").trim();
  const phone = String(body.phone || "").trim();
  if (!customerName) throw httpError(400, "Нэрээ оруулна уу");
  if (!phone) throw httpError(400, "Утасны дугаараа оруулна уу");

  const t = now();
  await run(
    `INSERT INTO orders
      (id, product_id, product_name, amount, size, color, customer_name, phone, email,
       method, status, qpay_invoice_id, qpay_qr, qpay_urls, note, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?, ?, ?)`,
    [
      id,
      product.id,
      product.name,
      amount,
      String(body.size || "").slice(0, 40),
      String(body.color || "").slice(0, 40),
      customerName.slice(0, 80),
      phone.slice(0, 40),
      String(body.email || "").slice(0, 120),
      method,
      payment?.invoiceId || null,
      payment?.qr || null,
      payment?.urls ? JSON.stringify(payment.urls) : null,
      String(body.note || "").slice(0, 500),
      t
    ]
  );
  return { id, amount };
}

const rateBuckets = new Map();

function hitRateLimit(req, name, limit, windowMs) {
  const now = Date.now();
  const id = `${name}:${req.ip || "unknown"}`;
  let b = rateBuckets.get(id);
  if (!b || now > b.reset) {
    b = { count: 0, reset: now + windowMs };
    rateBuckets.set(id, b);
  }
  b.count += 1;
  if (rateBuckets.size > 5000) {
    for (const [k, v] of rateBuckets) {
      if (now > v.reset) rateBuckets.delete(k);
    }
  }
  return b.count > limit;
}

app.post(
  "/api/orders",
  h(async (req, res) => {
    if (hitRateLimit(req, "order", 10, 10 * 60 * 1000)) {
      throw httpError(429, "Хэт олон захиалга илгээгдлээ. Хэсэг хүлээгээд дахин оролдоно уу.");
    }
    const body = req.body || {};
    const row = await get(`SELECT * FROM products WHERE id = ?`, [body.productId]);
    if (!row) throw httpError(404, "Бараа олдсонгүй");
    const product = rowToProduct(row);
    if (product.soldOut) throw httpError(409, "Энэ бараа дууссан байна");
    const amount = moneyToNumber(product.price);
    if (amount <= 0) throw httpError(400, "Үнэ буруу байна");

    const { id } = await createOrder(req, { method: "bank", product, amount });
    const settings = await getSettings();
    res.json({
      orderId: id,
      method: "bank",
      bank: {
        name: settings.bank_name || "",
        account: settings.bank_account || "",
        holder: settings.bank_holder || "",
        note: settings.bank_note || ""
      },
      amount
    });
  })
);

app.post(
  "/api/checkout/qpay",
  h(async (req, res) => {
    if (!isQpayConfigured()) throw httpError(503, "QPay тохируулаагүй байна");
    if (hitRateLimit(req, "qpay", 10, 10 * 60 * 1000)) {
      throw httpError(429, "Хэт олон нэхэмжлэл үүсгэлээ. Хэсэг хүлээгээд дахин оролдоно уу.");
    }
    const body = req.body || {};
    const row = await get(`SELECT * FROM products WHERE id = ?`, [body.productId]);
    if (!row) throw httpError(404, "Бараа олдсонгүй");
    const product = rowToProduct(row);
    if (product.soldOut) throw httpError(409, "Энэ бараа дууссан байна");
    const amount = moneyToNumber(product.price);
    if (amount <= 0) throw httpError(400, "Үнэ буруу байна");

    const orderId = uid();
    const callback = `${baseUrl(req)}/api/qpay/callback`;
    const inv = await createInvoice({
      orderId,
      amount,
      description: `${product.name}${body.size ? " · " + body.size : ""}`,
      callbackUrl: callback
    });

    await createOrder(req, {
      method: "qpay",
      product,
      amount,
      id: orderId,
      payment: { invoiceId: inv.invoice_id, qr: inv.qr_image, urls: inv.urls }
    });

    res.json({
      orderId,
      invoiceId: inv.invoice_id,
      qr: inv.qr_image,
      urls: inv.urls || [],
      amount
    });
  })
);

app.get(
  "/api/orders/:id/status",
  h(async (req, res) => {
    let order = await get(`SELECT * FROM orders WHERE id = ?`, [req.params.id]);
    if (!order) throw httpError(404, "Захиалга олдсонгүй");

    if (order.method === "qpay" && order.status === "pending" && order.qpay_invoice_id) {
      try {
        const r = await checkPayment(order.qpay_invoice_id);
        if (r.paid) {
          await run(`UPDATE orders SET status = 'paid', paid_at = ? WHERE id = ?`, [now(), order.id]);
          order = await get(`SELECT * FROM orders WHERE id = ?`, [order.id]);
        }
      } catch {
        // QPay may be temporarily unreachable; keep pending
      }
    }
    res.json({ status: order.status, method: order.method, paidAt: order.paid_at });
  })
);

app.post(
  "/api/orders/:id/claim",
  h(async (req, res) => {
    const order = await get(`SELECT * FROM orders WHERE id = ?`, [req.params.id]);
    if (!order) throw httpError(404, "Захиалга олдсонгүй");
    await run(`UPDATE orders SET note = ? WHERE id = ?`, [
      `${order.note || ""}\n[client] төлсөн гэж мэдэгдсэн`,
      order.id
    ]);
    res.json({ ok: true });
  })
);

app.post(
  "/api/qpay/callback",
  h(async (req, res) => {
    if (hitRateLimit(req, "qpaycb", 60, 60 * 1000)) return res.json({ ok: true });
    const invoiceId =
      req.body?.invoice_id || req.body?.object_id || req.query?.invoice_id || null;
    if (!invoiceId) return res.json({ ok: true });
    const order = await get(`SELECT * FROM orders WHERE qpay_invoice_id = ?`, [invoiceId]);
    if (order && order.status === "pending") {
      try {
        const r = await checkPayment(invoiceId);
        if (r.paid) {
          await run(`UPDATE orders SET status = 'paid', paid_at = ? WHERE id = ?`, [now(), order.id]);
        }
      } catch {
        /* ignore */
      }
    }
    res.json({ ok: true });
  })
);

// ------------------------------------------------------------------
// auth
// ------------------------------------------------------------------

const attempts = new Map();

app.get(
  "/api/auth/me",
  h(async (req, res) => {
    const s = readSession(req);
    if (!s) return res.json({ user: null });
    const u = await get(`SELECT id, email, name, role FROM users WHERE id = ?`, [s.sub]);
    res.json({ user: u || null });
  })
);

app.post(
  "/api/auth/login",
  h(async (req, res) => {
    const email = String(req.body?.email || "").trim().toLowerCase();
    const password = String(req.body?.password || "");
    const key = `${req.ip}:${email}`;
    const nowMs = Date.now();
    const rec = attempts.get(key) || { count: 0, until: 0 };
    if (rec.until > nowMs) throw httpError(429, "Хэт олон оролдлого. 15 минутын дараа дахин оролдоно уу.");
    const user = await get(`SELECT * FROM users WHERE email = ?`, [email]);
    const ok = user ? await verifyPassword(password, user.password_hash) : false;
    if (!ok) {
      rec.count++;
      if (rec.count >= 8) {
        rec.count = 0;
        rec.until = nowMs + 15 * 60 * 1000;
      }
      attempts.set(key, rec);
      throw httpError(401, "Имэйл эсвэл нууц үг буруу");
    }
    attempts.delete(key);
    setSession(res, user);
    res.json({ user: { id: user.id, email: user.email, name: user.name, role: user.role } });
  })
);

app.post("/api/auth/logout", (_req, res) => {
  clearSession(res);
  res.json({ ok: true });
});

app.get(
  "/api/auth/invite/:token",
  h(async (req, res) => {
    const inv = await get(`SELECT * FROM invites WHERE token = ?`, [req.params.token]);
    if (!inv || inv.used_at || new Date(inv.expires_at) < new Date()) {
      throw httpError(404, "Урилга хүчингүй эсвэл хугацаа дууссан");
    }
    res.json({ email: inv.email, role: inv.role });
  })
);

app.post(
  "/api/auth/accept-invite",
  h(async (req, res) => {
    const token = String(req.body?.token || "");
    const name = String(req.body?.name || "").trim();
    const password = String(req.body?.password || "");
    if (password.length < 6) throw httpError(400, "Нууц үг доод тал нь 6 тэмдэгт байх ёстой");
    const inv = await get(`SELECT * FROM invites WHERE token = ?`, [token]);
    if (!inv || inv.used_at || new Date(inv.expires_at) < new Date()) {
      throw httpError(400, "Урилга хүчингүй эсвэл хугацаа дууссан");
    }
    const existing = await get(`SELECT id FROM users WHERE email = ?`, [inv.email]);
    if (existing) throw httpError(409, "Энэ имэйлээр бүртгэл байна");
    const id = uid();
    await run(
      `INSERT INTO users (id, email, name, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?, ?)`,
      [id, inv.email, name || inv.email.split("@")[0], await hashPassword(password), inv.role, now()]
    );
    await run(`UPDATE invites SET used_at = ? WHERE token = ?`, [now(), token]);
    const user = await get(`SELECT * FROM users WHERE id = ?`, [id]);
    setSession(res, user);
    res.json({ user: { id: user.id, email: user.email, name: user.name, role: user.role } });
  })
);

app.post(
  "/api/setup",
  h(async (req, res) => {
    const users = await get(`SELECT COUNT(*) AS c FROM users`);
    if (Number(users?.c || 0) > 0) throw httpError(403, "Setup аль хэдийн хийгдсэн");
    const email = String(req.body?.email || "").trim().toLowerCase();
    const name = String(req.body?.name || "").trim();
    const password = String(req.body?.password || "");
    if (!email.includes("@")) throw httpError(400, "Имэйл буруу");
    if (password.length < 6) throw httpError(400, "Нууц үг доод тал нь 6 тэмдэгт");
    const id = uid();
    await run(
      `INSERT INTO users (id, email, name, password_hash, role, created_at) VALUES (?, ?, ?, ?, 'owner', ?)`,
      [id, email, name || "Owner", await hashPassword(password), now()]
    );
    const user = await get(`SELECT * FROM users WHERE id = ?`, [id]);
    setSession(res, user);
    res.json({ user: { id: user.id, email: user.email, name: user.name, role: user.role } });
  })
);

// ------------------------------------------------------------------
// admin
// ------------------------------------------------------------------

app.get(
  "/api/admin/products",
  requireAuth,
  h(async (_req, res) => {
    const rows = await all(`SELECT * FROM products ORDER BY sort_order ASC, created_at ASC`);
    res.json(rows.map((r) => rowToProduct(r)));
  })
);

app.post(
  "/api/admin/products",
  requireAuth,
  h(async (req, res) => {
    const p = cleanProduct(req.body);
    const id = await insertProduct(p);
    const row = await get(`SELECT * FROM products WHERE id = ?`, [id]);
    res.status(201).json(rowToProduct(row));
  })
);

app.put(
  "/api/admin/products/:id",
  requireAuth,
  h(async (req, res) => {
    const existing = await get(`SELECT * FROM products WHERE id = ?`, [req.params.id]);
    if (!existing) throw httpError(404, "Бараа олдсонгүй");
    const p = cleanProduct({ ...rowToProduct(existing), ...req.body });
    await run(
      `UPDATE products SET name=?, category=?, price=?, old_price=?, badge=?, description=?,
        sizes=?, size_text=?, colors=?, availability=?, stock=?, images=?, sold_out=?, is_new=?,
        sort_order=?, updated_at=? WHERE id=?`,
      [
        p.name,
        p.category,
        p.price,
        p.old_price,
        p.badge,
        p.description,
        p.sizes ? JSON.stringify(p.sizes) : null,
        p.size_text,
        JSON.stringify(p.colors),
        p.availability,
        p.stock,
        JSON.stringify(p.images),
        p.sold_out,
        p.is_new,
        p.sort_order,
        now(),
        req.params.id
      ]
    );
    const row = await get(`SELECT * FROM products WHERE id = ?`, [req.params.id]);
    res.json(rowToProduct(row));
  })
);

app.delete(
  "/api/admin/products/:id",
  requireAuth,
  h(async (req, res) => {
    await run(`DELETE FROM products WHERE id = ?`, [req.params.id]);
    res.json({ ok: true });
  })
);

// upload a product photo from the admin panel (base64 data URL -> DB)
app.post(
  "/api/admin/media",
  requireAuth,
  h(async (req, res) => {
    const raw = String(req.body?.dataUrl || "");
    const m = /^data:(image\/(?:png|jpeg|jpg|webp|gif|avif));base64,([A-Za-z0-9+/=\s]+)$/.exec(raw);
    if (!m) throw httpError(400, "Зургийн формат буруу (PNG, JPG, WEBP, GIF, AVIF)");
    const base64 = m[2].replace(/\s+/g, "");
    const size = Buffer.byteLength(base64, "base64");
    if (size > 4.5 * 1024 * 1024) throw httpError(413, "Зураг 4.5MB-аас бага байх ёстой");
    const id = uid();
    const mime = m[1] === "image/jpg" ? "image/jpeg" : m[1];
    await run(`INSERT INTO media (id, mime, data, created_at) VALUES (?, ?, ?, ?)`, [
      id,
      mime,
      base64,
      now()
    ]);
    res.status(201).json({ id, url: `/media/${id}`, size });
  })
);

app.delete(
  "/api/admin/media/:id",
  requireAuth,
  h(async (req, res) => {
    await run(`DELETE FROM media WHERE id = ?`, [req.params.id]);
    res.json({ ok: true });
  })
);

app.get(
  "/api/admin/orders",
  requireAuth,
  h(async (_req, res) => {
    const rows = await all(`SELECT * FROM orders ORDER BY created_at DESC LIMIT 500`);
    res.json(
      rows.map((r) => ({
        id: r.id,
        productName: r.product_name,
        productId: r.product_id,
        amount: r.amount,
        size: r.size,
        color: r.color,
        customerName: r.customer_name,
        phone: r.phone,
        email: r.email,
        method: r.method,
        status: r.status,
        note: r.note,
        createdAt: r.created_at,
        paidAt: r.paid_at
      }))
    );
  })
);

app.put(
  "/api/admin/orders/:id",
  requireAuth,
  h(async (req, res) => {
    const status = String(req.body?.status || "");
    if (!["pending", "paid", "shipped", "cancelled"].includes(status)) {
      throw httpError(400, "Статус буруу");
    }
    await run(`UPDATE orders SET status = ?, paid_at = CASE WHEN ? = 'paid' THEN ? ELSE paid_at END WHERE id = ?`, [
      status,
      status,
      now(),
      req.params.id
    ]);
    res.json({ ok: true });
  })
);

app.get(
  "/api/admin/users",
  requireOwner,
  h(async (_req, res) => {
    const rows = await all(`SELECT id, email, name, role, created_at FROM users ORDER BY created_at ASC`);
    res.json(rows);
  })
);

app.post(
  "/api/admin/invites",
  requireOwner,
  h(async (req, res) => {
    const email = String(req.body?.email || "").trim().toLowerCase();
    if (!email.includes("@")) throw httpError(400, "Имэйл буруу");
    const role = req.body?.role === "owner" ? "owner" : "admin";
    const token = makeInviteToken();
    const expires = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
    await run(
      `INSERT INTO invites (token, email, role, created_by, expires_at) VALUES (?, ?, ?, ?, ?)`,
      [token, email, role, req.user.sub, expires]
    );
    const link = `${baseUrl(req)}/admin.html?invite=${token}`;
    let sent = false;
    try {
      const r = await sendInvite(email, link, role);
      sent = r.sent;
    } catch {
      sent = false;
    }
    res.json({ link, sent, expires });
  })
);

app.get(
  "/api/admin/invites",
  requireOwner,
  h(async (_req, res) => {
    const rows = await all(`SELECT * FROM invites ORDER BY expires_at DESC LIMIT 100`);
    res.json(rows);
  })
);

app.delete(
  "/api/admin/invites/:token",
  requireOwner,
  h(async (req, res) => {
    await run(`DELETE FROM invites WHERE token = ?`, [req.params.token]);
    res.json({ ok: true });
  })
);

app.put(
  "/api/admin/users/:id/role",
  requireOwner,
  h(async (req, res) => {
    const role = req.body?.role;
    if (!["admin", "owner"].includes(role)) throw httpError(400, "Эрх буруу");
    if (role === "owner") {
      await run(`UPDATE users SET role = 'admin' WHERE role = 'owner'`);
    }
    await run(`UPDATE users SET role = ? WHERE id = ?`, [role, req.params.id]);
    res.json({ ok: true });
  })
);

app.delete(
  "/api/admin/users/:id",
  requireOwner,
  h(async (req, res) => {
    if (req.params.id === req.user.sub) throw httpError(400, "Өөрийгөө устгах боломжгүй");
    await run(`DELETE FROM users WHERE id = ?`, [req.params.id]);
    res.json({ ok: true });
  })
);

app.post(
  "/api/admin/transfer-owner",
  requireOwner,
  h(async (req, res) => {
    const targetId = String(req.body?.userId || "");
    if (!targetId) throw httpError(400, "Хэрэглэгч сонгоно уу");
    const target = await get(`SELECT * FROM users WHERE id = ?`, [targetId]);
    if (!target) throw httpError(404, "Хэрэглэгч олдсонгүй");
    await run(`UPDATE users SET role = 'admin' WHERE role = 'owner'`);
    await run(`UPDATE users SET role = 'owner' WHERE id = ?`, [targetId]);
    clearSession(res);
    res.json({ ok: true, message: "Owner эрх шилжлээ. Дахин нэвтэрнэ үү." });
  })
);

app.put(
  "/api/admin/password",
  requireAuth,
  h(async (req, res) => {
    const current = String(req.body?.current || "");
    const next = String(req.body?.next || "");
    if (next.length < 6) throw httpError(400, "Шинэ нууц үг доод тал нь 6 тэмдэгт");
    const user = await get(`SELECT * FROM users WHERE id = ?`, [req.user.sub]);
    if (!user || !(await verifyPassword(current, user.password_hash))) {
      throw httpError(401, "Одоогийн нууц үг буруу");
    }
    await run(`UPDATE users SET password_hash = ? WHERE id = ?`, [await hashPassword(next), user.id]);
    res.json({ ok: true });
  })
);

app.get(
  "/api/admin/settings",
  requireAuth,
  h(async (_req, res) => {
    res.json(await getSettings());
  })
);

app.put(
  "/api/admin/settings",
  requireOwner,
  h(async (req, res) => {
    const allowed = [
      "bank_name",
      "bank_account",
      "bank_holder",
      "bank_note",
      "site_phone",
      "site_instagram",
      "site_address",
      "delivery_note"
    ];
    for (const key of allowed) {
      if (typeof req.body?.[key] === "string") {
        await run(
          `INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
          [key, req.body[key].slice(0, 1000)]
        );
      }
    }
    res.json(await getSettings());
  })
);

// ---- SEO: robots, sitemap, indexable product pages ----
const INDEX_HTML = path.join(__dirname, "public", "index.html");

function htmlEscape(value) {
  return String(value ?? "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[c]);
}

function absoluteUrl(req, file) {
  if (!file) return baseUrl(req) + "/images/placeholder.svg";
  if (/^https?:\/\//i.test(file)) return file;
  if (file.startsWith("data:")) return baseUrl(req) + "/images/placeholder.svg";
  return baseUrl(req) + "/" + String(file).replace(/^\/+/, "");
}

function priceNumber(value) {
  return Number(String(value || "").replace(/[^\d]/g, "")) || 0;
}

function renderIndexHtml(req) {
  let html = fs.readFileSync(INDEX_HTML, "utf8");
  const origin = baseUrl(req);
  const host = origin.replace(/^https?:\/\//, "");
  html = html.split("https://kunilovers.mn").join(origin);
  html = html.split("kunilovers.mn").join(host);
  const verification = process.env.GOOGLE_SITE_VERIFICATION;
  if (verification) {
    html = html.replace(
      "</head>",
      `<meta name="google-site-verification" content="${htmlEscape(verification)}">\n</head>`
    );
  }
  return html;
}

app.get("/", (req, res) => {
  res.setHeader("Cache-Control", "no-cache");
  res.type("html").send(renderIndexHtml(req));
});

app.get("/robots.txt", (req, res) => {
  const origin = baseUrl(req);
  res
    .type("text/plain")
    .send(
      [
        "User-agent: *",
        "Allow: /",
        "Disallow: /admin",
        "Disallow: /admin.html",
        "Disallow: /api/",
        "",
        `Sitemap: ${origin}/sitemap.xml`,
        ""
      ].join("\n")
    );
});

app.get(
  "/sitemap.xml",
  h(async (req, res) => {
    const origin = baseUrl(req);
    const rows = await all("SELECT id, updated_at FROM products ORDER BY sort_order ASC, created_at ASC");
    const urls = [
      `<url><loc>${htmlEscape(origin)}/</loc><changefreq>daily</changefreq><priority>1.0</priority></url>`,
      ...rows.map((row) => {
        const lastmod = row.updated_at ? `<lastmod>${String(row.updated_at).slice(0, 10)}</lastmod>` : "";
        return `<url><loc>${htmlEscape(origin)}/p/${encodeURIComponent(row.id)}</loc>${lastmod}<changefreq>weekly</changefreq><priority>0.8</priority></url>`;
      })
    ].join("");
    res
      .type("application/xml")
      .send(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls}</urlset>`);
  })
);

app.get(
  "/p/:id",
  h(async (req, res) => {
    const row = await get("SELECT * FROM products WHERE id = ?", [req.params.id]);
    if (!row) {
      return res
        .status(404)
        .type("html")
        .send('<!doctype html><meta charset="utf-8"><title>Бараа олдсонгүй — KUNI.LOVERS</title><div style="font-family:sans-serif;padding:48px;text-align:center"><h1>Бараа олдсонгүй</h1><p><a href="/">Дэлгүүр рүү буцах</a></p></div>');
    }

    const product = rowToProduct(row);
    const origin = baseUrl(req);
    const url = `${origin}/p/${encodeURIComponent(product.id)}`;
    const image = absoluteUrl(req, product.images[0]);
    const title = `${product.name} — ${product.price} | KUNI.LOVERS`;
    const description = (product.description || "KUNI.LOVERS онлайн дэлгүүр — хувцас, гутал, гоёл.").slice(0, 158);
    const sizeLine = product.sizeText ? `Размер: ${product.sizeText}` : "Размер: Instagram DM-ээр лавлана";

    const jsonLd = {
      "@context": "https://schema.org",
      "@type": "Product",
      name: product.name,
      image: [image],
      description: product.description || product.name,
      sku: product.id,
      category: product.category,
      brand: { "@type": "Brand", name: "KUNI.LOVERS" },
      offers: {
        "@type": "Offer",
        url,
        priceCurrency: "MNT",
        price: priceNumber(product.price),
        availability: product.soldOut ? "https://schema.org/OutOfStock" : "https://schema.org/InStock",
        seller: { "@type": "Organization", name: "KUNI.LOVERS" }
      }
    };

    let html = renderIndexHtml();
    html = html
      .replace(/<title>[\s\S]*?<\/title>/, `<title>${htmlEscape(title)}</title>`)
      .replace(
        /<meta name="description" content="[^"]*">/,
        `<meta name="description" content="${htmlEscape(description)}">`
      )
      .replace(/<link rel="canonical" href="[^"]*">/, `<link rel="canonical" href="${htmlEscape(url)}">`)
      .replace(/<meta property="og:title" content="[^"]*">/, `<meta property="og:title" content="${htmlEscape(title)}">`)
      .replace(
        /<meta property="og:description" content="[^"]*">/,
        `<meta property="og:description" content="${htmlEscape(description)}">`
      )
      .replace(/<meta property="og:url" content="[^"]*">/, `<meta property="og:url" content="${htmlEscape(url)}">`)
      .replace(/<meta property="og:image" content="[^"]*">/, `<meta property="og:image" content="${htmlEscape(image)}">`)
      .replace("</head>", `<script type="application/ld+json">${JSON.stringify(jsonLd)}</script>\n</head>`)
      .replace(
        "</body>",
        `<noscript><div style="max-width:720px;margin:40px auto;padding:0 20px;font-family:Arial,sans-serif"><h1>${htmlEscape(product.name)}</h1><p><b>${htmlEscape(product.price)}</b></p><img src="${htmlEscape(image)}" alt="${htmlEscape(product.name)}" style="max-width:320px;width:100%"><p>${htmlEscape(product.description)}</p><p>${htmlEscape(sizeLine)}</p><p>${htmlEscape(product.availability || "")}</p><p><a href="/">Бүх барааг үзэх</a></p></div></noscript>\n</body>`
      );

    res.setHeader("Cache-Control", "no-cache");
    res.type("html").send(html);
  })
);

app.get("/product/:id", (req, res) => res.redirect(301, `/p/${encodeURIComponent(req.params.id)}`));

// admin page aliases
app.get("/admin", (_req, res) => res.sendFile(path.join(__dirname, "public", "admin.html")));

app.use((err, _req, res, _next) => {
  const status = err.status || 500;
  if (status >= 500) console.error(err);
  res.status(status).json({ error: err.message || "Серверийн алдаа" });
});

await initDb();
app.listen(PORT, () => {
  console.log(`KUNI.LOVERS shop listening on http://localhost:${PORT}`);
  console.log(`QPay: ${isQpayConfigured() ? "configured" : "not configured"} · email: ${mailConfigured() ? "configured" : "not configured"}`);
});
