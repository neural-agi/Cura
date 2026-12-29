import { loadEnvConfig } from "@next/env";
import { connect } from "../src/db/client";
import { doctors } from "../src/db/schema";
import { doctorFixtures } from "../src/clinic";

async function main() {
  loadEnvConfig(process.cwd());
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is required");
  const { db, client } = connect(url, 1);
  try {
    await db.insert(doctors).values(doctorFixtures).onConflictDoNothing();
    console.log("Fictional doctor fixtures seeded.");
  } finally {
    await client.end();
  }
}

main().catch(() => { console.error("Seeding failed. Check database connectivity and schema."); process.exitCode = 1; });
