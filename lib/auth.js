import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";

const SECRET = process.env.JWT_SECRET || "dev-only-change-me-kuni";
const COOKIE = "kuni_session";
const DAYS = 30;

export const hashPassword = (pw) => bcrypt.hash(pw, 10);
export const verifyPassword = (pw, hash) => bcrypt.compare(pw, hash);

export function signUser(user) {
  return jwt.sign({ sub: user.id, role: user.role, email: user.email }, SECRET, {
    expiresIn: `${DAYS}d`
  });
}

export function setSession(res, user) {
  res.cookie(COOKIE, signUser(user), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: DAYS * 24 * 60 * 60 * 1000,
    path: "/"
  });
}

export function clearSession(res) {
  res.clearCookie(COOKIE, { path: "/" });
}

export function readSession(req) {
  const token = req.cookies?.[COOKIE];
  if (!token) return null;
  try {
    return jwt.verify(token, SECRET);
  } catch {
    return null;
  }
}

export function requireAuth(req, res, next) {
  const s = readSession(req);
  if (!s) return res.status(401).json({ error: "Нэвтрэх шаардлагатай" });
  req.user = s;
  next();
}

export function requireOwner(req, res, next) {
  const s = readSession(req);
  if (!s) return res.status(401).json({ error: "Нэвтрэх шаардлагатай" });
  if (s.role !== "owner") return res.status(403).json({ error: "Зөвхөн owner эрхтэй" });
  req.user = s;
  next();
}

export function makeInviteToken() {
  return cryptoRandom();
}

function cryptoRandom() {
  const bytes = new Uint8Array(24);
  globalThis.crypto.getRandomValues(bytes);
  return Buffer.from(bytes).toString("base64url");
}
