import "./env.js";
import { provisionUser } from "./auth.js";
import { db } from "./db.js";
import * as s from "./schema.js";
import { eq } from "drizzle-orm";

const name = (process.env.ADMIN_NAME || process.env.INITIAL_ADMIN_NAME || "").trim() || "Admin";
const email = (process.env.ADMIN_EMAIL || process.env.INITIAL_ADMIN_EMAIL || "").trim();
const password = process.env.ADMIN_PASSWORD || process.env.INITIAL_ADMIN_PASSWORD;
if (!email || !password || password.length < 6) throw new Error("Set ADMIN_EMAIL and an ADMIN_PASSWORD with at least 6 characters");
if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("ADMIN_EMAIL must be a valid email address");
const existingAdmins = await db.select().from(s.user).where(eq(s.user.role, "Administrator"));
if (existingAdmins.length) throw new Error("Administrator already exists; bootstrap is disabled");
const existing = await db.select().from(s.user).where(eq(s.user.email, email.toLowerCase()));
if (existing.length) throw new Error("Email is already registered");
const created = await provisionUser({ name, email: email.toLowerCase(), password, role: "Administrator" });
await db.insert(s.setting).values({ key: "facilityName", value: "Selack Mortuary" }).onConflictDoNothing();
console.log(`Initial administrator provisioned: ${email}`);
await (await import("./db.js")).pool.end();
