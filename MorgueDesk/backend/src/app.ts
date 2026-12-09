import "./env.js";
import express, { type Request, type Response, type NextFunction } from "express";
import helmet from "helmet";
import { existsSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { toNodeHandler } from "better-auth/node";
import { auth } from "./auth.js";
import { pool } from "./db.js";
import { getHttpErrorStatus } from "./lib/http-error-status.js";
import { backendRoot, uploadRoot } from "./lib/paths.js";
import routes from "./routes/index.js";

const app = express();
await mkdir(uploadRoot, { recursive: true });

app.set("trust proxy", process.env.TRUST_PROXY === "true" ? 1 : false);
app.use(helmet({ crossOriginResourcePolicy: { policy: "same-site" } }));
app.use(express.json({ limit: "1mb" }));
app.use((req, res, next) => {
  const allowedOrigins = (process.env.FRONTEND_ORIGIN ?? "http://localhost:5173")
    .split(",")
    .map(origin => origin.trim())
    .filter(Boolean);
  const origin = req.headers.origin;
  if (origin && !allowedOrigins.includes(origin)) return res.status(403).json({ error: "Origin not allowed" });
  if (origin) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Access-Control-Allow-Credentials", "true");
    res.setHeader("Vary", "Origin");
  }
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  res.setHeader("Access-Control-Allow-Methods", "GET,POST,PUT,PATCH,DELETE,OPTIONS");
  if (req.method === "OPTIONS") return res.sendStatus(204);
  next();
});

const authAttempts = new Map<string, { count: number; resetAt: number }>();
app.all("/api/auth/*", async (req, res) => {
  if (req.path.endsWith("/sign-up/email")) return res.status(403).json({ error: "Public registration is disabled" });
  if (req.path.endsWith("/sign-in/email")) {
    const now = Date.now(), key = req.ip ?? req.socket.remoteAddress ?? "unknown";
    const record = authAttempts.get(key);
    if (!record || record.resetAt <= now) authAttempts.set(key, { count: 1, resetAt: now + 15 * 60_000 });
    else if (record.count >= 15) {
      res.setHeader("Retry-After", String(Math.max(1, Math.ceil((record.resetAt - now) / 1000))));
      return res.status(429).json({ error: "Too many sign-in attempts. Try again later." });
    }
    else record.count++;
    if (authAttempts.size > 2000) for (const [ip, item] of authAttempts) if (item.resetAt <= now) authAttempts.delete(ip);
    res.once("finish", () => {
      if (res.statusCode < 400) authAttempts.delete(key);
    });
  }
  return toNodeHandler(auth)(req, res);
});

app.use("/api", routes);
const frontendDist = path.resolve(backendRoot, "../frontend/dist");
if (existsSync(frontendDist)) {
  app.use(express.static(frontendDist, { index: false }));
  app.get("*", (req, res, next) => {
    if (req.path === "/api" || req.path.startsWith("/api/")) return res.status(404).json({ error: "Endpoint not found" });
    res.sendFile(path.join(frontendDist, "index.html"), error => { if (error) next(error); });
  });
} else app.use((_req, res) => res.status(404).json({ error: "Endpoint not found" }));
app.use((err: Error & { status?: unknown; statusCode?: unknown; code?: unknown }, _req: Request, res: Response, next: NextFunction) => {
  if (res.headersSent) return next(err);
  const status = getHttpErrorStatus(err);
  const causeCode = typeof err.cause === "object" && err.cause !== null && "code" in err.cause && typeof err.cause.code === "string"
    ? err.cause.code
    : undefined;
  const code = typeof err.code === "string" ? err.code : causeCode;
  console.error("Request failed", {
    name: err.name,
    message: err.message,
    status,
    code,
    detail: (err as any).detail,
    table: (err as any).table,
    column: (err as any).column,
    constraint: (err as any).constraint,
    where: (err as any).where,
    stack: err.stack,
    cause: err.cause,
  });

  let clientError = status < 500 ? err.message : "Internal server error";
  if (status === 409 && code === "23505") clientError = "A record with that value already exists";
  else if (status === 404 && code === "ENOENT") clientError = "File not found";

  res.status(status).json({ error: clientError });
});

export { app, pool };
