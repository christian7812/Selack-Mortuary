import type { Request, Response, NextFunction } from "express";
import { fromNodeHeaders } from "better-auth/node";
import { auth } from "../auth.js";
import { db } from "../db.js";
import * as s from "../schema.js";
import { can, canAuthenticate, type Role } from "../lib/access.js";
import {
  csvCell,
  idParam,
  optionalText,
  paginationParams,
  reportRange,
  requiredText,
  validDate,
  validIsoDate,
} from "../lib/request-data.js";

export { csvCell, idParam, optionalText, paginationParams, reportRange, requiredText, validDate, validIsoDate };

export type Actor = { id: string; name: string; email: string; role: Role };
export type AuthRequest = Request & { actor?: Actor };

export async function actor(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const session = await auth.api.getSession({ headers: fromNodeHeaders(req.headers) });
    const u = session?.user as { id: string; name: string; email: string; role?: string; active?: boolean } | undefined;
    if (!u || !canAuthenticate(u.active, u.role)) return res.status(401).json({ error: "Sign in required" });
    req.actor = { id: u.id, name: u.name, email: u.email, role: u.role };
    next();
  } catch (error) { next(error); }
}
export function permission(action: string) {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!req.actor || !can(req.actor.role, action)) return res.status(403).json({ error: "Insufficient permission" });
    next();
  };
}
export function auditEntry(req: AuthRequest, action: string, entity: string, entityId?: string | number, details?: Record<string, unknown>) {
  return {
    userId: req.actor?.id ?? null, action, entity, entityId: entityId == null ? null : String(entityId),
    details,
  };
}
export async function audit(req: AuthRequest, action: string, entity: string, entityId?: string | number, details?: Record<string, unknown>) {
  await db.insert(s.auditLog).values(auditEntry(req, action, entity, entityId, details));
}
export function wrap(fn: (req: AuthRequest, res: Response) => Promise<unknown>) {
  return (req: Request, res: Response, next: NextFunction) => Promise.resolve(fn(req as AuthRequest, res)).catch(next);
}
