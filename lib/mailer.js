import nodemailer from "nodemailer";

export function mailConfigured() {
  return !!(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
}

let transporter = null;

function getTransport() {
  if (transporter) return transporter;
  if (!mailConfigured()) return null;
  transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    secure: String(process.env.SMTP_SECURE || "false") === "true",
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
  });
  return transporter;
}

export async function sendInvite(email, link, role) {
  const tx = getTransport();
  if (!tx) return { sent: false };
  const from = process.env.SMTP_FROM || process.env.SMTP_USER;
  await tx.sendMail({
    from,
    to: email,
    subject: "KUNI.LOVERS admin урилга",
    text: `Сайн байна уу?\n\nТанд KUNI.LOVERS онлайн дэлгүүрийн ${role === "owner" ? "owner" : "admin"} эрх нээгдлээ.\n\nДараах линкээр орж нууц үгээ үүсгэнэ үү:\n${link}\n\nЛинк 7 хоногийн дотор хүчинтэй.`,
    html: `<p>Сайн байна уу?</p><p>Танд <b>KUNI.LOVERS</b> онлайн дэлгүүрийн <b>${role === "owner" ? "owner" : "admin"}</b> эрх нээгдлээ.</p><p><a href="${link}">Нууц үгээ үүсгэх</a></p><p>Линк 7 хоногийн дотор хүчинтэй.</p>`
  });
  return { sent: true };
}
