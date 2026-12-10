import { NextResponse, type NextRequest } from "next/server";
import { v2 as cloudinary } from "cloudinary";
import { getStaff, getCustomer } from "@/lib/auth/session";
import { rateLimit, RateLimitError } from "@/lib/rate-limit";

const MAX_BYTES = 4 * 1024 * 1024;
const FOLDERS = new Set(["general", "products", "categories", "brands", "banners", "promotions", "avatars", "returns", "cms"]);

function sniff(buf: Buffer): string | null {
  if (buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "jpg";
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "png";
  if (buf.subarray(0, 4).toString() === "RIFF" && buf.subarray(8, 12).toString() === "WEBP") return "webp";
  if (buf.subarray(4, 12).toString() === "ftypavif") return "avif";
  return null;
}

export async function POST(req: NextRequest) {
  // CSRF: only accept same-origin uploads.
  const origin = req.headers.get("origin");
  if (origin && new URL(origin).host !== req.headers.get("host")) {
    return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  }
  const staff = await getStaff();
  const customer = staff ? null : await getCustomer();
  if (!staff && !customer) return NextResponse.json({ error: "Please log in to upload images." }, { status: 401 });

  if (!process.env.CLOUDINARY_CLOUD_NAME || !process.env.CLOUDINARY_API_KEY || !process.env.CLOUDINARY_API_SECRET) {
    return NextResponse.json({ error: "Image uploads are not configured. Add Cloudinary credentials or paste an image URL." }, { status: 503 });
  }
  try {
    await rateLimit("upload", staff ? 120 : 10, 600, staff?.id ?? customer!.id);
  } catch (e) {
    if (e instanceof RateLimitError) return NextResponse.json({ error: e.message }, { status: 429 });
    throw e;
  }

  const form = await req.formData();
  const file = form.get("file");
  let folder = String(form.get("folder") ?? "general");
  if (!FOLDERS.has(folder)) folder = "general";
  if (!staff) folder = "returns"; // customers may only upload return evidence
  if (!(file instanceof File)) return NextResponse.json({ error: "No file uploaded" }, { status: 400 });
  if (file.size > MAX_BYTES) return NextResponse.json({ error: "Image must be 4 MB or smaller." }, { status: 413 });
  const buf = Buffer.from(await file.arrayBuffer());
  const kind = sniff(buf);
  if (!kind) return NextResponse.json({ error: "Only JPG, PNG, WEBP or AVIF images are allowed." }, { status: 415 });

  cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
    secure: true,
  });
  try {
    const result = await new Promise<{ secure_url: string; public_id: string }>((resolve, reject) => {
      cloudinary.uploader
        .upload_stream({ folder: `mantrasphere/${folder}`, resource_type: "image", allowed_formats: ["jpg", "png", "webp", "avif"] }, (err, res) =>
          err || !res ? reject(err) : resolve(res as { secure_url: string; public_id: string }),
        )
        .end(buf);
    });
    return NextResponse.json({ url: result.secure_url, publicId: result.public_id });
  } catch (e) {
    console.error("[upload]", e);
    return NextResponse.json({ error: "Upload failed. Please try again." }, { status: 502 });
  }
}
