/**
 * One-off update for databases created before the MantraSphere Mart release.
 *   npm run migrate:mart              # shows what would change, writes nothing
 *   npm run migrate:mart -- --apply   # makes the changes
 * Only values still equal to the old defaults are touched; anything edited by hand is kept.
 */
import { config } from "dotenv";
config({ path: ".env.local" });
import mongoose from "mongoose";
import { CmsPage, Setting } from "../src/models/system";

const OLD = "MantraSphere Store";
const NEW = "MantraSphere Mart";

async function main() {
  if (!process.env.MONGODB_URI) throw new Error("MONGODB_URI is not set");
  const apply = process.argv.includes("--apply");
  await mongoose.connect(process.env.MONGODB_URI);
  let changes = 0;
  const step = async (label: string, run: () => Promise<unknown>) => {
    changes++;
    console.log(`${apply ? "Updating" : "Would update"}: ${label}`);
    if (apply) await run();
  };

  const s = await Setting.findOne({ key: "site" }).lean();
  if (s?.storeName === OLD) await step(`store name → ${NEW}`, () => Setting.updateOne({ key: "site" }, { $set: { storeName: NEW } }));
  if (s?.company?.name === OLD) await step("company name (also printed on invoices) → MantraSphere Innovations", () => Setting.updateOne({ key: "site" }, { $set: { "company.name": "MantraSphere Innovations" } }));

  for (const p of await CmsPage.find({ body: { $regex: OLD } }).lean())
    await step(`page "${p.title}": ${OLD} → ${NEW}`, () => CmsPage.updateOne({ _id: p._id }, { $set: { body: p.body!.replaceAll(OLD, NEW) } }));

  console.log(!changes ? "Already up to date." : apply ? "Done." : "Nothing was changed. Run again with --apply to make these updates.");
  await mongoose.disconnect();
}

main().catch(async (e) => {
  console.error(e);
  await mongoose.disconnect();
  process.exit(1);
});
