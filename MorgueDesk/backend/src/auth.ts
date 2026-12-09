import "./env.js";
import { randomUUID } from "node:crypto";
import { betterAuth } from "better-auth";
import { APIError } from "better-auth/api";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { eq } from "drizzle-orm";
import { db } from "./db.js";
import * as schema from "./schema.js";
import { auditLog } from "./schema.js";

const secret = process.env.BETTER_AUTH_SECRET;
if (!secret || secret.length < 32) throw new Error("BETTER_AUTH_SECRET must contain at least 32 characters");
const trustedOrigins = (process.env.FRONTEND_ORIGIN ?? "http://localhost:5173")
  .split(",")
  .map(origin => origin.trim())
  .filter(Boolean);

export const auth = betterAuth({
  database: drizzleAdapter(db, { provider: "pg", schema }),
  secret,
  baseURL: process.env.BETTER_AUTH_URL ?? "http://localhost:8000",
  trustedOrigins,
  emailAndPassword: { enabled: true, disableSignUp: true, minPasswordLength: 6 },
  databaseHooks: {
    session: {
      create: {
        before: async (session) => {
          const [account] = await db
            .select({ active: schema.user.active })
            .from(schema.user)
            .where(eq(schema.user.id, session.userId));
          if (!account || account.active === false) {
            throw new APIError("UNAUTHORIZED", { message: "Invalid email or password" });
          }
        },
        after: async (created) => {
          await db.insert(auditLog).values({
            userId: created.userId,
            action: "login",
            entity: "session",
          });
        },
      },
      delete: {
        after: async (deleted) => {
          await db.insert(auditLog).values({ userId: deleted.userId, action: "logout", entity: "session" });
        },
      },
    },
  },
  session: { expiresIn: 60 * 60 * 8, updateAge: 60 * 30, cookieCache: { enabled: false } },
  user: {
    additionalFields: {
      role: { type: "string", required: false, defaultValue: "Staff", input: false },
      active: { type: "boolean", required: false, defaultValue: true, input: false },
    },
  },
  advanced: { useSecureCookies: process.env.NODE_ENV === "production", defaultCookieAttributes: { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production" } },
});

export async function provisionUser(
  input: { name: string; email: string; password: string; role: "Administrator" | "Staff" },
  onCreated?: (created: typeof schema.user.$inferSelect, writeAudit: (entry: typeof schema.auditLog.$inferInsert) => Promise<void>) => Promise<void>,
) {
  const passwordHash = await (await auth.$context).password.hash(input.password);
  const id = randomUUID();
  return db.transaction(async tx => {
    const [created] = await tx.insert(schema.user).values({
      id, name: input.name, email: input.email.toLowerCase(), emailVerified: false,
      role: input.role, active: true,
    }).returning();
    await tx.insert(schema.account).values({
      id: randomUUID(), accountId: id, providerId: "credential", userId: id, password: passwordHash,
    });
    if (onCreated) {
      await onCreated(created, async entry => {
        await tx.insert(schema.auditLog).values(entry);
      });
    }
    return created;
  });
}
