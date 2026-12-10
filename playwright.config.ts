import { defineConfig } from "@playwright/test";
import { config } from "dotenv";
config({ path: ".env.local" });

/**
 * End-to-end tests. Run against a server started with a seeded database:
 *   npx tsx scripts/dev-db.ts        (or point MONGODB_URI at a test Atlas DB)
 *   npm run seed -- --samples && npm run build && npx next start -p 3100
 *   npm run test:e2e
 */
export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: false,
  workers: 1,
  timeout: 60_000,
  globalTimeout: 10 * 60_000,
  use: { baseURL: process.env.E2E_BASE_URL ?? "http://localhost:3100", trace: "off", screenshot: "only-on-failure" },
  reporter: [["list"]],
});
