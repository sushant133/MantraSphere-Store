import { NextResponse, type NextRequest } from "next/server";
import mongoose from "mongoose";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import fs from "node:fs/promises";
import path from "node:path";
import { connectDB } from "@/lib/db";
import { Order, Invoice } from "@/models/order";
import { getStaff, getCustomer } from "@/lib/auth/session";
import { hasPermission } from "@/lib/permissions";

const ascii = (s: unknown) => String(s ?? "").replace(/[^\x20-\x7E]/g, "?");
const money = (n: number) => "Rs. " + new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n ?? 0);

/** Invoice PDF. Accessible to staff with invoices:view or to the customer who owns the order. */
export async function GET(_req: NextRequest, ctx: RouteContext<"/api/invoices/[orderId]">) {
  const { orderId } = await ctx.params;
  if (!mongoose.isValidObjectId(orderId)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  await connectDB();
  const order = await Order.findById(orderId).lean();
  if (!order) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const staff = await getStaff();
  const customer = staff ? null : await getCustomer();
  const allowed = (staff && hasPermission(staff, "invoices", "view")) || (customer && order.user && String(order.user) === customer.id);
  if (!allowed) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const inv = order.invoice ? await Invoice.findById(order.invoice).lean() : null;
  if (!inv) return NextResponse.json({ error: "Invoice has not been issued yet." }, { status: 404 });

  const pdf = await PDFDocument.create();
  const page = pdf.addPage([595, 842]);
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const navy = rgb(0.043, 0.122, 0.294);
  const orange = rgb(1, 0.416, 0.075);
  const grey = rgb(0.4, 0.42, 0.47);
  const M = 40;
  let y = 800;
  const text = (t: string, x: number, yy: number, o: { size?: number; f?: typeof font; color?: ReturnType<typeof rgb> } = {}) =>
    page.drawText(ascii(t), { x, y: yy, size: o.size ?? 9, font: o.f ?? font, color: o.color ?? rgb(0.1, 0.1, 0.15) });
  const right = (t: string, xr: number, yy: number, o: { size?: number; f?: typeof font; color?: ReturnType<typeof rgb> } = {}) => {
    const f = o.f ?? font;
    const w = f.widthOfTextAtSize(ascii(t), o.size ?? 9);
    text(t, xr - w, yy, o);
  };

  const c = inv.company ?? {};
  // Brand logo (public/logo.png), placed left of the company name.
  let nameX = M;
  try {
    const logo = await pdf.embedPng(await fs.readFile(path.join(process.cwd(), "public", "logo.png")));
    const h = 46;
    const w = (logo.width / logo.height) * h;
    page.drawImage(logo, { x: M, y: y - 30, width: w, height: h });
    nameX = M + w + 10;
  } catch {
    /* logo optional */
  }
  text(c.name ?? "MantraSphere Mart", nameX, y, { size: 16, f: bold, color: navy });
  right(inv.vatRegistered ? "TAX INVOICE" : "INVOICE", 555, y, { size: 16, f: bold });
  y -= 16;
  if (c.address) text(c.address, nameX, y, { color: grey });
  y -= 12;
  text([c.phone, c.email].filter(Boolean).join("  |  "), nameX, y, { color: grey });
  y -= 12;
  text(`PAN: ${c.pan ?? "-"}${inv.vatRegistered && c.vatNumber ? `   VAT Reg. No: ${c.vatNumber}` : ""}`, M, y, { f: bold });
  right(`Invoice No: ${inv.invoiceNumber}`, 555, y + 24, { f: bold });
  right(`Date: ${new Date(inv.issuedAt).toLocaleDateString("en-GB", { timeZone: "Asia/Kathmandu" })}`, 555, y + 12);
  right(`Order: ${order.orderNumber}`, 555, y);
  y -= 14;
  page.drawLine({ start: { x: M, y }, end: { x: 555, y }, thickness: 1.5, color: orange });
  y -= 18;

  const a = order.shippingAddress;
  text("Bill / Ship to", M, y, { f: bold, color: navy });
  text("Payment", 360, y, { f: bold, color: navy });
  y -= 13;
  text(order.customer?.name ?? "", M, y);
  text(`${order.paymentMethod.replace("_", " ").toUpperCase()} - ${order.paymentStatus}`, 360, y);
  y -= 12;
  text(`${a.street}, Ward ${a.ward}, ${a.municipality}`, M, y);
  y -= 12;
  text(`${a.district}, ${a.province}`, M, y);
  y -= 12;
  text(`${order.customer?.phone ?? ""}  ${order.customer?.email ?? ""}`, M, y);
  y -= 22;

  // Table
  const cols = [M, 70, 330, 380, 470];
  page.drawRectangle({ x: M, y: y - 5, width: 515, height: 18, color: navy });
  ["#", "Item", "Qty", "Rate", "Amount"].forEach((h, i) => (i < 2 ? text(h, cols[i] + 4, y, { f: bold, color: rgb(1, 1, 1) }) : right(h, i === 4 ? 551 : cols[i + 1] - 6, y, { f: bold, color: rgb(1, 1, 1) })));
  y -= 20;
  order.items.forEach((it, i) => {
    text(String(i + 1), cols[0] + 4, y);
    const name = ascii(`${it.name}${it.variantLabel ? ` (${it.variantLabel})` : ""}`);
    text(name.length > 52 ? name.slice(0, 51) + "." : name, cols[1] + 4, y);
    right(String(it.quantity), cols[3] - 6, y);
    right(money(it.finalUnitPrice), cols[4] - 6, y);
    right(money(it.lineTotal), 551, y);
    y -= 14;
    if (it.discountLabel) {
      text(`Offer: ${it.discountLabel} (MRP ${money(it.unitPrice)})`, cols[1] + 4, y, { size: 7, color: grey });
      y -= 12;
    }
  });
  page.drawLine({ start: { x: M, y: y + 4 }, end: { x: 555, y: y + 4 }, thickness: 0.5, color: grey });
  y -= 12;
  const line = (label: string, v: string, b = false) => {
    text(label, 360, y, { f: b ? bold : font });
    right(v, 551, y, { f: b ? bold : font });
    y -= 14;
  };
  const itemsTotal = order.items.reduce((s, i) => s + i.lineTotal, 0);
  line("Items total", money(itemsTotal));
  if (order.cartDiscount) line("Cart offer discount", `- ${money(order.cartDiscount)}`);
  if (order.couponDiscount) line(`Coupon ${order.coupon?.code ?? ""}`, `- ${money(order.couponDiscount)}`);
  if (inv.vatRegistered && order.taxAmount > 0) {
    const taxable = order.taxInclusive ? itemsTotal - order.cartDiscount - order.couponDiscount - order.taxAmount : itemsTotal - order.cartDiscount - order.couponDiscount;
    line("Taxable amount", money(taxable));
    line(`VAT @ ${order.vatRate}%`, money(order.taxAmount));
  }
  line("Delivery charge", order.shippingFee ? money(order.shippingFee) : "Free");
  page.drawRectangle({ x: 355, y: y - 5, width: 200, height: 18, color: rgb(0.93, 0.95, 0.98) });
  line("Grand total", money(order.total), true);
  y -= 20;
  if (!inv.vatRegistered) text("This is not a VAT invoice. The seller is not registered for VAT.", M, y, { size: 8, color: grey });
  y -= 12;
  text("Thank you for shopping with MantraSphere Mart. Goods once sold are subject to our return policy.", M, y, { size: 8, color: grey });
  text("Computer generated invoice.", M, 40, { size: 7, color: grey });

  const bytes = await pdf.save();
  return new Response(new Uint8Array(bytes), {
    headers: { "Content-Type": "application/pdf", "Content-Disposition": `inline; filename="${inv.invoiceNumber}.pdf"`, "Cache-Control": "private, no-store" },
  });
}
