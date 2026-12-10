import "server-only";
import nodemailer, { type Transporter } from "nodemailer";

let transporter: Transporter | null = null;

export function emailConfigured(): boolean {
  return Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
}

function getTransporter() {
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT ?? 587),
      secure: Number(process.env.SMTP_PORT ?? 587) === 465,
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    });
  }
  return transporter;
}

function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

/**
 * Sends a transactional email. When SMTP is not configured the email is NOT sent;
 * we log a warning instead (no pretending it was delivered).
 */
export async function sendEmail(to: string | string[], subject: string, lines: string[], cta?: { label: string; url: string }) {
  if (!emailConfigured()) {
    console.warn(`[email] SMTP not configured — skipped "${subject}" to ${Array.isArray(to) ? to.join(",") : to}`);
    return { sent: false };
  }
  const html = `
  <div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;border:1px solid #e5e7eb;border-radius:12px;overflow:hidden">
    <div style="background:#0b1f4b;color:#fff;padding:14px 24px;font-size:18px;font-weight:bold"><img src="${appUrl("/logo.png")}" alt="" width="36" height="40" style="vertical-align:middle;background:#fff;border-radius:50%;padding:3px;margin-right:10px" />MantraSphere <span style="color:#ff6a13">Mart</span></div>
    <div style="padding:24px;color:#1f2937;font-size:14px;line-height:1.6">
      ${lines.map((l) => `<p>${escapeHtml(l)}</p>`).join("")}
      ${cta ? `<p><a href="${encodeURI(cta.url)}" style="display:inline-block;background:#ff6a13;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none">${escapeHtml(cta.label)}</a></p>` : ""}
    </div>
  </div>`;
  try {
    await getTransporter().sendMail({
      from: process.env.SMTP_FROM ?? `MantraSphere Mart <${process.env.SMTP_USER}>`,
      to,
      subject,
      text: lines.join("\n\n") + (cta ? `\n\n${cta.label}: ${cta.url}` : ""),
      html,
    });
    return { sent: true };
  } catch (e) {
    console.error("[email] send failed", e);
    return { sent: false };
  }
}

export function appUrl(path = ""): string {
  const base = (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
  return base + path;
}
