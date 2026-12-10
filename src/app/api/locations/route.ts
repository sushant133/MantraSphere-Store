import { NextResponse, type NextRequest } from "next/server";
import { connectDB } from "@/lib/db";
import { Location } from "@/models/system";

/** Province → district → municipality lookup for address forms. */
export async function GET(req: NextRequest) {
  const parent = req.nextUrl.searchParams.get("parent");
  const type = req.nextUrl.searchParams.get("type") ?? "province";
  if (!["province", "district", "municipality"].includes(type)) return NextResponse.json([], { status: 400 });
  await connectDB();
  const filter: Record<string, unknown> = { type, isActive: true };
  if (type !== "province") {
    if (!parent) return NextResponse.json([]);
    const p = await Location.findOne({ name: parent, type: type === "district" ? "province" : "district" }).select("_id").lean();
    if (!p) return NextResponse.json([]);
    filter.parent = p._id;
  }
  const rows = await Location.find(filter).select("name wards").sort({ name: 1 }).lean();
  return NextResponse.json(rows.map((r) => ({ name: r.name, wards: r.wards ?? null })), {
    headers: { "Cache-Control": "public, s-maxage=3600" },
  });
}
