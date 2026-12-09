import "./env.js";
import { app, pool } from "./app.js";
import { syncEnvAdmins, watchEnvAdmins } from "./lib/env-admins.js";

const port = Number(process.env.PORT ?? 8000);
const host = process.env.HOST ?? (process.env.RENDER || process.env.NODE_ENV === "production" ? "0.0.0.0" : "127.0.0.1");
await syncEnvAdmins().catch((error) => console.error("[env-admins] Initial sync failed:", error));
const stopWatchingEnv = watchEnvAdmins();
const server = app.listen(port, host, () => console.log(`MorgueDesk API listening on ${host}:${port}`));
const shutdown = () => {
  stopWatchingEnv();
  server.close(() => void pool.end());
};
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
