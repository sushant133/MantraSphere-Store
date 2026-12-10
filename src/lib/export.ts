import "server-only";
import ExcelJS from "exceljs";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

export type ExportColumn = { header: string; key: string; width?: number };

export async function toXlsx(sheetName: string, columns: ExportColumn[], rows: Record<string, unknown>[]): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "MantraSphere Mart";
  const ws = wb.addWorksheet(sheetName.slice(0, 31));
  ws.columns = columns.map((c) => ({ header: c.header, key: c.key, width: c.width ?? 18 }));
  ws.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
  ws.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0B1F4B" } };
  for (const r of rows) {
    // Neutralise spreadsheet formula injection in user-supplied text.
    const safe: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(r)) safe[k] = typeof v === "string" && /^[=+\-@]/.test(v) ? `'${v}` : v;
    ws.addRow(safe);
  }
  ws.views = [{ state: "frozen", ySplit: 1 }];
  return Buffer.from(await wb.xlsx.writeBuffer());
}

/** Minimal tabular PDF report (A4 landscape, paginated). */
export async function toPdfTable(title: string, subtitle: string, columns: ExportColumn[], rows: Record<string, unknown>[]): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const W = 842, H = 595, M = 32;
  const usable = W - M * 2;
  const totalW = columns.reduce((s, c) => s + (c.width ?? 18), 0);
  const widths = columns.map((c) => ((c.width ?? 18) / totalW) * usable);
  const navy = rgb(0.043, 0.122, 0.294);
  const clip = (s: string, w: number, f = font, size = 8) => {
    let t = s.replace(/[^\x20-\x7E]/g, "?");
    while (t.length > 1 && f.widthOfTextAtSize(t, size) > w - 6) t = t.slice(0, -2) + "…".replace("…", ".");
    return t;
  };
  let page = pdf.addPage([W, H]);
  let y = H - M;
  const header = () => {
    page.drawText("MantraSphere Mart", { x: M, y, size: 10, font: bold, color: rgb(1, 0.416, 0.075) });
    y -= 18;
    page.drawText(clip(title, usable, bold, 14), { x: M, y, size: 14, font: bold, color: navy });
    y -= 14;
    page.drawText(clip(subtitle, usable, font, 9), { x: M, y, size: 9, font, color: rgb(0.4, 0.4, 0.45) });
    y -= 18;
    page.drawRectangle({ x: M, y: y - 4, width: usable, height: 16, color: navy });
    let x = M;
    columns.forEach((c, i) => {
      page.drawText(clip(c.header, widths[i], bold), { x: x + 3, y, size: 8, font: bold, color: rgb(1, 1, 1) });
      x += widths[i];
    });
    y -= 16;
  };
  header();
  rows.forEach((r, idx) => {
    if (y < M + 14) {
      page = pdf.addPage([W, H]);
      y = H - M;
      header();
    }
    if (idx % 2 === 0) page.drawRectangle({ x: M, y: y - 4, width: usable, height: 14, color: rgb(0.96, 0.965, 0.975) });
    let x = M;
    columns.forEach((c, i) => {
      const v = r[c.key];
      page.drawText(clip(v == null ? "" : v instanceof Date ? v.toISOString().slice(0, 16).replace("T", " ") : String(v), widths[i]), { x: x + 3, y, size: 8, font, color: rgb(0.1, 0.1, 0.15) });
      x += widths[i];
    });
    y -= 14;
  });
  if (!rows.length) page.drawText("No records for the selected filters.", { x: M, y, size: 9, font });
  return pdf.save();
}

export function fileResponse(body: Buffer | Uint8Array, filename: string, type: "xlsx" | "pdf") {
  return new Response(new Uint8Array(body), {
    headers: {
      "Content-Type": type === "xlsx" ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" : "application/pdf",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
