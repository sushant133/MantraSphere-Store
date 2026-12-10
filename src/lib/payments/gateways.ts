import "server-only";
import crypto from "node:crypto";

/**
 * Official gateway integrations. Every success path is verified server-to-server
 * with the gateway before an order is marked paid — callbacks alone are never
 * trusted. Sandbox vs production is controlled by *_ENV=production.
 */

/* ---------------------------------- eSewa --------------------------------- */
// Docs: https://developer.esewa.com.np/pages/Epay (ePay v2)
const esewaProd = () => process.env.ESEWA_ENV === "production";
export const esewa = {
  formUrl: () => (esewaProd() ? "https://epay.esewa.com.np/api/epay/main/v2/form" : "https://rc-epay.esewa.com.np/api/epay/main/v2/form"),
  statusUrl: () => (esewaProd() ? "https://esewa.com.np/api/epay/transaction/status/" : "https://rc.esewa.com.np/api/epay/transaction/status/"),

  sign(message: string): string {
    return crypto.createHmac("sha256", process.env.ESEWA_SECRET_KEY!).update(message).digest("base64");
  },

  buildForm(p: { amount: number; transactionUuid: string; successUrl: string; failureUrl: string }) {
    const productCode = process.env.ESEWA_PRODUCT_CODE!;
    const total = p.amount.toFixed(2).replace(/\.00$/, "");
    const signed = "total_amount,transaction_uuid,product_code";
    const signature = esewa.sign(`total_amount=${total},transaction_uuid=${p.transactionUuid},product_code=${productCode}`);
    return {
      url: esewa.formUrl(),
      fields: {
        amount: total,
        tax_amount: "0",
        total_amount: total,
        transaction_uuid: p.transactionUuid,
        product_code: productCode,
        product_service_charge: "0",
        product_delivery_charge: "0",
        success_url: p.successUrl,
        failure_url: p.failureUrl,
        signed_field_names: signed,
        signature,
      },
    };
  },

  /** Verifies the signed `data` payload eSewa appends to the success URL. */
  decodeCallback(data: string): Record<string, string> | null {
    try {
      const json = JSON.parse(Buffer.from(data, "base64").toString("utf8")) as Record<string, string>;
      const fields = String(json.signed_field_names ?? "").split(",").filter(Boolean);
      if (!fields.length || !json.signature) return null;
      const msg = fields.map((f) => `${f}=${json[f]}`).join(",");
      const expected = esewa.sign(msg);
      const a = Buffer.from(expected);
      const b = Buffer.from(String(json.signature));
      if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
      return json;
    } catch {
      return null;
    }
  },

  async checkStatus(transactionUuid: string, amount: number) {
    const total = amount.toFixed(2).replace(/\.00$/, "");
    const url = `${esewa.statusUrl()}?product_code=${encodeURIComponent(process.env.ESEWA_PRODUCT_CODE!)}&total_amount=${total}&transaction_uuid=${encodeURIComponent(transactionUuid)}`;
    const res = await fetch(url, { cache: "no-store" });
    if (!res.ok) throw new Error(`eSewa status check failed (${res.status})`);
    const body = (await res.json()) as { status?: string; ref_id?: string; total_amount?: number | string };
    return { complete: body.status === "COMPLETE" && Number(body.total_amount) === Number(total), refId: body.ref_id, raw: body };
  },
};

/* ---------------------------------- Khalti -------------------------------- */
// Docs: https://docs.khalti.com/khalti-epayment/
const khaltiBase = () => (process.env.KHALTI_ENV === "production" ? "https://khalti.com/api/v2/" : "https://dev.khalti.com/api/v2/");
export const khalti = {
  async initiate(p: {
    amount: number;
    orderId: string;
    orderName: string;
    returnUrl: string;
    websiteUrl: string;
    customer: { name: string; email?: string; phone: string };
  }) {
    const res = await fetch(khaltiBase() + "epayment/initiate/", {
      method: "POST",
      headers: { Authorization: `Key ${process.env.KHALTI_SECRET_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        return_url: p.returnUrl,
        website_url: p.websiteUrl,
        amount: Math.round(p.amount * 100), // paisa
        purchase_order_id: p.orderId,
        purchase_order_name: p.orderName,
        customer_info: { name: p.customer.name, email: p.customer.email, phone: p.customer.phone },
      }),
      cache: "no-store",
    });
    const body = (await res.json()) as { pidx?: string; payment_url?: string; detail?: string };
    if (!res.ok || !body.pidx || !body.payment_url) throw new Error(body.detail ?? "Khalti initiation failed");
    return { pidx: body.pidx, paymentUrl: body.payment_url };
  },

  async lookup(pidx: string) {
    const res = await fetch(khaltiBase() + "epayment/lookup/", {
      method: "POST",
      headers: { Authorization: `Key ${process.env.KHALTI_SECRET_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ pidx }),
      cache: "no-store",
    });
    const body = (await res.json()) as { status?: string; total_amount?: number; transaction_id?: string };
    return { status: body.status ?? "Unknown", amountPaisa: body.total_amount ?? 0, transactionId: body.transaction_id, raw: body };
  },
};

/* --------------------------------- Fonepay -------------------------------- */
// Fonepay merchant web-payment (redirect) integration. Field order follows the
// Fonepay merchant integration document; confirm against the copy Fonepay issues
// with your merchant credentials before going live.
const fonepayBase = () => (process.env.FONEPAY_ENV === "production" ? "https://clientapi.fonepay.com" : "https://dev-clientapi.fonepay.com");
function fonepayHmac(values: string[]) {
  return crypto.createHmac("sha512", process.env.FONEPAY_SECRET_KEY!).update(values.join(",")).digest("hex");
}
export const fonepay = {
  buildRedirect(p: { prn: string; amount: number; returnUrl: string; remarks1: string; remarks2: string }) {
    const PID = process.env.FONEPAY_MERCHANT_CODE!;
    const MD = "P";
    const AMT = p.amount.toFixed(2);
    const CRN = "NPR";
    const d = new Date();
    const DT = `${String(d.getMonth() + 1).padStart(2, "0")}/${String(d.getDate()).padStart(2, "0")}/${d.getFullYear()}`;
    const R1 = p.remarks1.slice(0, 50);
    const R2 = p.remarks2.slice(0, 50);
    const RU = p.returnUrl;
    const DV = fonepayHmac([PID, MD, p.prn, AMT, CRN, DT, R1, R2, RU]);
    const qs = new URLSearchParams({ PID, MD, PRN: p.prn, AMT, CRN, DT, R1, R2, DV, RU });
    return `${fonepayBase()}/api/merchantRequest?${qs.toString()}`;
  },

  async verify(p: { prn: string; amount: number; bid: string; uid: string }) {
    const PID = process.env.FONEPAY_MERCHANT_CODE!;
    const AMT = p.amount.toFixed(2);
    const DV = fonepayHmac([PID, AMT, p.prn, p.bid, p.uid]);
    const qs = new URLSearchParams({ PRN: p.prn, PID, BID: p.bid, AMT, UID: p.uid, DV });
    const res = await fetch(`${fonepayBase()}/api/merchantRequest/verificationMerchant?${qs}`, { cache: "no-store" });
    const text = await res.text();
    const success = /<response_code>\s*successful\s*<\/response_code>/i.test(text) && /<success>\s*true\s*<\/success>/i.test(text);
    return { success, raw: text.slice(0, 2000) };
  },
};
