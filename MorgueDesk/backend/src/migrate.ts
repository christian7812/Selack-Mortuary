import path from "node:path";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { backendRoot } from "./lib/paths.js";
import { db, pool } from "./db.js";

try {
  await migrate(db, { migrationsFolder: path.join(backendRoot, "drizzle") });
  console.log("Database migrations applied successfully");
} finally {
  await pool.end();
}
