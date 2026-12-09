import dotenv from "dotenv";
import { randomUUID } from "node:crypto";
import { existsSync, watch, type FSWatcher } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { and, eq } from "drizzle-orm";
import { auth, provisionUser } from "../auth.js";
import { db } from "../db.js";
import * as s from "../schema.js";
import { backendRoot } from "./paths.js";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function getEnvFilePath(): string {
  return process.env.ENV_FILE
    ? path.resolve(process.env.ENV_FILE)
    : path.resolve(backendRoot, "../.env");
}

type AdminSpec = {
  slot: string;
  name: string;
  email: string;
  password: string;
};

function readAdminSpecs(envVars: Record<string, string>): AdminSpec[] {
  const specs: AdminSpec[] = [];
  const slots = [
    {
      slot: "ADMIN",
      name: envVars.ADMIN_NAME ?? envVars.INITIAL_ADMIN_NAME ?? "",
      email: envVars.ADMIN_EMAIL ?? envVars.INITIAL_ADMIN_EMAIL ?? "",
      password: envVars.ADMIN_PASSWORD ?? envVars.INITIAL_ADMIN_PASSWORD ?? "",
    },
    {
      slot: "ADMIN_2",
      name: envVars.ADMIN_2_NAME ?? "",
      email: envVars.ADMIN_2_EMAIL ?? "",
      password: envVars.ADMIN_2_PASSWORD ?? "",
    },
  ];

  for (const item of slots) {
    const email = item.email.trim().toLowerCase();
    const password = item.password;
    if (!email && !password) continue;
    if (!EMAIL_RE.test(email) || password.length < 6) {
      console.warn(`[env-admins] Skipping ${item.slot}: valid email and password (6+ chars) required`);
      continue;
    }
    specs.push({
      slot: item.slot,
      name: item.name.trim() || "Admin",
      email,
      password,
    });
  }
  return specs;
}

let inFlight: Promise<void> | null = null;

export function syncEnvAdmins(): Promise<void> {
  if (inFlight) return inFlight;
  inFlight = runSync().finally(() => {
    inFlight = null;
  });
  return inFlight;
}

async function runSync(): Promise<void> {
  const envPath = getEnvFilePath();
  if (!existsSync(envPath)) return;

  const raw = await readFile(envPath, "utf8");
  const parsed = dotenv.parse(raw);
  const specs = readAdminSpecs(parsed);
  if (!specs.length) return;

  const passwordHasher = (await auth.$context).password;

  for (const spec of specs) {
    const [existing] = await db.select().from(s.user).where(eq(s.user.email, spec.email));
    if (!existing) {
      await provisionUser({
        name: spec.name,
        email: spec.email,
        password: spec.password,
        role: "Administrator",
      });
      console.log(`[env-admins] Provisioned ${spec.slot}: ${spec.email}`);
      continue;
    }

    const passwordHash = await passwordHasher.hash(spec.password);
    await db.transaction(async (tx) => {
      await tx
        .update(s.user)
        .set({
          name: spec.name,
          role: "Administrator",
          active: true,
          updatedAt: new Date(),
        })
        .where(eq(s.user.id, existing.id));

      const [cred] = await tx
        .select({ id: s.account.id })
        .from(s.account)
        .where(and(eq(s.account.userId, existing.id), eq(s.account.providerId, "credential")));

      if (cred) {
        await tx
          .update(s.account)
          .set({ password: passwordHash, updatedAt: new Date() })
          .where(eq(s.account.id, cred.id));
      } else {
        await tx.insert(s.account).values({
          id: randomUUID(),
          accountId: existing.id,
          providerId: "credential",
          userId: existing.id,
          password: passwordHash,
        });
      }
    });
    console.log(`[env-admins] Synced ${spec.slot}: ${spec.email}`);
  }
}

export function watchEnvAdmins(): () => void {
  const envPath = getEnvFilePath();
  const dir = path.dirname(envPath);
  const filename = path.basename(envPath);
  let timer: NodeJS.Timeout | undefined;
  let watcher: FSWatcher | undefined;

  const trigger = () => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      void syncEnvAdmins().catch((error) => {
        console.error("[env-admins] Failed to sync .env admins:", error);
      });
    }, 250);
  };

  try {
    watcher = watch(dir, (_eventType, changed) => {
      if (!changed || changed === filename) trigger();
    });
  } catch (error) {
    console.warn("[env-admins] Could not watch .env directory:", error);
  }

  return () => {
    if (timer) clearTimeout(timer);
    watcher?.close();
  };
}
