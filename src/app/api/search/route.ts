import { NextResponse, type NextRequest } from "next/server";
import { searchSuggestions } from "@/services/catalog";

export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams.get("q") ?? "";
  try {
    const data = await searchSuggestions(q);
    return NextResponse.json(data, { headers: { "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300" } });
  } catch (e) {
    console.error("[search]", e);
    return NextResponse.json({ products: [], categories: [] }, { status: 500 });
  }
}
