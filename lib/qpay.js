/**
 * QPay v2 merchant API.
 * Docs: https://developer.qpay.mn
 *
 * Required env:
 *   QPAY_CLIENT_ID, QPAY_CLIENT_SECRET, QPAY_INVOICE_CODE
 * Optional:
 *   QPAY_BASE_URL (default https://merchant.qpay.mn)
 *   PUBLIC_BASE_URL (https://your-site.onrender.com)
 */

const BASE = (process.env.QPAY_BASE_URL || "https://merchant.qpay.mn").replace(/\/+$/, "");

export function isQpayConfigured() {
  return !!(process.env.QPAY_CLIENT_ID && process.env.QPAY_CLIENT_SECRET && process.env.QPAY_INVOICE_CODE);
}

let cached = { token: null, exp: 0 };

async function getToken() {
  if (cached.token && Date.now() < cached.exp) return cached.token;
  const basic = Buffer.from(
    `${process.env.QPAY_CLIENT_ID}:${process.env.QPAY_CLIENT_SECRET}`
  ).toString("base64");

  const res = await fetch(`${BASE}/v2/auth/token`, {
    method: "POST",
    headers: { Authorization: `Basic ${basic}` }
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.access_token) {
    throw new Error(`QPay auth failed: ${res.status} ${JSON.stringify(data)}`);
  }
  cached = { token: data.access_token, exp: Date.now() + 25 * 60 * 1000 };
  return cached.token;
}

export async function createInvoice({ orderId, amount, description, callbackUrl }) {
  if (!isQpayConfigured()) throw new Error("QPay тохируулаагүй байна");
  const token = await getToken();

  const body = {
    invoice_code: process.env.QPAY_INVOICE_CODE,
    sender_invoice_no: orderId,
    invoice_receiver_code: "terminal",
    invoice_description: description || `KUNI.LOVERS захиалга ${orderId}`,
    amount: Number(amount),
    callback_url: callbackUrl
  };

  const res = await fetch(`${BASE}/v2/invoice`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify(body)
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.invoice_id) {
    throw new Error(`QPay invoice failed: ${res.status} ${JSON.stringify(data)}`);
  }
  return data;
}

export async function checkPayment(invoiceId) {
  if (!isQpayConfigured()) throw new Error("QPay тохируулаагүй байна");
  const token = await getToken();

  const res = await fetch(`${BASE}/v2/payment/check`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      object_type: "INVOICE",
      object_id: invoiceId,
      offset: { page_number: 1, page_limit: 100 }
    })
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`QPay check failed: ${res.status}`);
  const paid = Number(data.paid_amount || 0);
  const count = Number(data.count || 0);
  return { paid: count > 0 && paid > 0, paidAmount: paid, raw: data };
}
