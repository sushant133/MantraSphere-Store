/** Connectivity check for configured services (read-only): npx tsx scripts/check-services.ts */
import { config } from "dotenv";
config({ path: ".env.local", quiet: true });
import mongoose from "mongoose";
import { v2 as cloudinary } from "cloudinary";

async function main() {
  try {
    await mongoose.connect(process.env.MONGODB_URI!, { serverSelectionTimeoutMS: 15000 });
    const db = mongoose.connection.db!;
    const admin = db.admin();
    const hello = await admin.command({ hello: 1 });
    const cols = await db.listCollections().toArray();
    console.log(`MongoDB: connected to "${db.databaseName}" (replica set ${hello.setName ?? "none"}, transactions ${hello.setName ? "supported" : "NOT supported"}), ${cols.length} existing collections${cols.length ? ": " + cols.map((c) => c.name).join(", ") : ""}`);
    await mongoose.disconnect();
  } catch (e) {
    console.log("MongoDB: FAILED —", (e as Error).message);
  }
  try {
    cloudinary.config({ cloud_name: process.env.CLOUDINARY_CLOUD_NAME, api_key: process.env.CLOUDINARY_API_KEY, api_secret: process.env.CLOUDINARY_API_SECRET });
    const r = await cloudinary.api.ping();
    console.log("Cloudinary:", r.status === "ok" ? "credentials OK" : JSON.stringify(r));
  } catch (e) {
    const err = e as { error?: { message?: string }; message?: string };
    console.log("Cloudinary: FAILED —", err.error?.message ?? err.message);
  }
}
main();
