import "./env.js";
import net from "node:net";
import pg from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import * as schema from "./schema.js";

if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required");
const databaseUrl = new URL(process.env.DATABASE_URL);
const usesNeon = databaseUrl.hostname.endsWith(".neon.tech");

function createIpv4Stream() {
  const socket = new net.Socket();
  const connect = socket.connect.bind(socket);
  Object.defineProperty(socket, "connect", {
    value: (port: number, host: string) => connect({ port, host, family: 4 }),
  });
  return socket;
}

if (usesNeon && databaseUrl.searchParams.get("sslmode") !== "verify-full") {
  throw new Error("Neon DATABASE_URL must use sslmode=verify-full");
}

export const pool = new pg.Pool({
  connectionString: databaseUrl.toString(),
  max: 15,
  connectionTimeoutMillis: 10_000,
  ...(usesNeon ? { stream: createIpv4Stream } : {}),
});
export const db = drizzle(pool, { schema });
