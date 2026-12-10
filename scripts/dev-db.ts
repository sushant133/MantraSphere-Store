/**
 * Local throwaway MongoDB replica set for development/testing (transactions need a replica set).
 *   npx tsx scripts/dev-db.ts      → prints MONGODB_URI and keeps running until Ctrl+C
 * Data lives in .devdb/ so it survives restarts. Not for production.
 */
import { MongoMemoryReplSet } from "mongodb-memory-server";
import fs from "node:fs";

async function main() {
  fs.mkdirSync(".devdb", { recursive: true });
  const rs = await MongoMemoryReplSet.create({
    replSet: { count: 1, storageEngine: "wiredTiger" },
    instanceOpts: [{ port: 27027, dbPath: ".devdb" }],
  });
  const uri = rs.getUri("mantrasphere");
  fs.writeFileSync(".devdb/uri.txt", uri);
  console.log(`MONGODB_URI=${uri}`);
  const stop = async () => {
    await rs.stop({ doCleanup: false });
    process.exit(0);
  };
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);
}
main();
