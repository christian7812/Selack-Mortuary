import express from "express";
import multer from "multer";
import { randomUUID } from "node:crypto";
import { unlink } from "node:fs/promises";
import path from "node:path";
import { and, desc, eq, ilike, inArray, isNull, or, sql } from "drizzle-orm";
import * as s from "../schema.js";
import { db } from "../db.js";
import { provisionUser } from "../auth.js";
import { calculateDaysInCare } from "../lib/days-in-care.js";
import { formatMortuaryId } from "../lib/mortuary-id.js";
import { isStorageCategory } from "../lib/storage-category.js";
import { buildOperationalReportPdf } from "../lib/report-pdf.js";
import { buildDeceasedRegisterPdf, buildSingleDeceasedPdf } from "../lib/records-pdf.js";
import { isRole } from "../lib/access.js";
import { hasValidFileSignature } from "../lib/file-signature.js";
import { uploadRoot } from "../lib/paths.js";
import { actor, auditEntry, csvCell, idParam, optionalText, paginationParams, permission, reportRange, requiredText, validIsoDate, wrap, type AuthRequest } from "./shared.js";

const api = express.Router();
api.use(actor);
function publicDeceased(record: typeof s.deceased.$inferSelect) {
  const { placeOfDeath: _placeOfDeath, initialCondition: _initialCondition, ...publicRecord } = record;
  return publicRecord;
}

async function buildReportData(from: Date, to: Date) {
  const records = await db.select({
    mortuaryId: s.deceased.mortuaryId,
    fullName: s.deceased.fullName,
    gender: s.deceased.gender,
    age: s.deceased.age,
    dateOfDeath: s.deceased.dateOfDeath,
    admissionAt: s.deceased.admissionAt,
    status: s.deceased.status,
  }).from(s.deceased).where(and(sql`${s.deceased.admissionAt} >= ${from}`, sql`${s.deceased.admissionAt} <= ${to}`));
  const [assignments, releases, statuses, facilitySetting] = await Promise.all([
    db.select().from(s.storageAssignment).where(isNull(s.storageAssignment.releasedAt)),
    db.select().from(s.releaseRequest).where(and(sql`${s.releaseRequest.createdAt} >= ${from}`, sql`${s.releaseRequest.createdAt} <= ${to}`)),
    db.select({ status: s.deceased.status, count: sql<number>`count(*)::int` }).from(s.deceased).groupBy(s.deceased.status),
    db.select({ value: s.setting.value }).from(s.setting).where(eq(s.setting.key, "facilityName")),
  ]);
  const stored = statuses.find(x => x.status === "Stored")?.count ?? 0;
  const released = statuses.find(x => x.status === "Released")?.count ?? 0;
  return {
    from,
    to,
    facilityName: facilitySetting[0]?.value || "Selack Mortuary",
    admissions: records.length,
    stored,
    released,
    vipAssignments: assignments.filter(x => x.category === "VIP").length,
    standardAssignments: assignments.filter(x => x.category === "Standard").length,
    completedReleases: releases.filter(x => x.status === "Completed").length,
    records,
  };
}
api.get("/me", (req: AuthRequest, res) => res.json({ user: req.actor }));
api.get("/dashboard", permission("deceased:read"), wrap(async (_req, res) => {
  const [records, current, released, assignments, recent, activity] = await Promise.all([
    db.select({ count: sql<number>`count(*)::int` }).from(s.deceased),
    db.select({ count: sql<number>`count(*)::int` }).from(s.deceased).where(eq(s.deceased.status, "Stored")),
    db.select({ count: sql<number>`count(*)::int` }).from(s.deceased).where(eq(s.deceased.status, "Released")),
    db.select().from(s.storageAssignment).where(isNull(s.storageAssignment.releasedAt)),
    db.select({ id: s.deceased.id, mortuaryId: s.deceased.mortuaryId, fullName: s.deceased.fullName, admissionAt: s.deceased.admissionAt, status: s.deceased.status }).from(s.deceased).orderBy(desc(s.deceased.createdAt)).limit(6),
    db.select({ id: s.auditLog.id, action: s.auditLog.action, entity: s.auditLog.entity, entityId: s.auditLog.entityId, createdAt: s.auditLog.createdAt }).from(s.auditLog).orderBy(desc(s.auditLog.createdAt)).limit(8),
  ]);
  res.json({
    totals: { deceased: records[0]?.count ?? 0, admissions: current[0]?.count ?? 0, stored: current[0]?.count ?? 0, released: released[0]?.count ?? 0 },
    storage: {
      vip: assignments.filter(x => x.category === "VIP").length,
      standard: assignments.filter(x => x.category === "Standard").length,
    },
    recent,
    activity,
  });
}));

api.get("/deceased", permission("deceased:read"), wrap(async (req, res) => {
  const q = typeof req.query.q === "string" ? req.query.q.trim() : "";
  const { limit, offset } = paginationParams(req.query);
  const rows = await db.select({
    id: s.deceased.id,
    mortuaryId: s.deceased.mortuaryId,
    fullName: s.deceased.fullName,
    gender: s.deceased.gender,
    dateOfDeath: s.deceased.dateOfDeath,
    admissionAt: s.deceased.admissionAt,
    status: s.deceased.status,
  }).from(s.deceased).where(q ? or(ilike(s.deceased.fullName, `%${q}%`), ilike(s.deceased.mortuaryId, `%${q}%`)) : undefined).orderBy(desc(s.deceased.createdAt)).limit(limit).offset(offset);

  const ids = rows.map(r => r.id);
  const completedReleases = ids.length
    ? await db.select({
        deceasedId: s.releaseRequest.deceasedId,
        daysInCare: s.releaseRequest.daysInCare,
        completedAt: s.releaseRequest.completedAt,
      }).from(s.releaseRequest).where(and(inArray(s.releaseRequest.deceasedId, ids), eq(s.releaseRequest.status, "Completed"))).orderBy(desc(s.releaseRequest.completedAt))
    : [];
  const releaseByDeceased = new Map<number, { daysInCare: number | null; completedAt: Date | null }>();
  for (const rel of completedReleases) {
    if (!releaseByDeceased.has(rel.deceasedId)) releaseByDeceased.set(rel.deceasedId, rel);
  }

  const now = new Date();
  res.json(rows.map(row => {
    const rel = releaseByDeceased.get(row.id);
    let daysInCare: number | null = rel?.daysInCare ?? null;
    if (daysInCare === null) {
      try {
        daysInCare = calculateDaysInCare(row.admissionAt, rel?.completedAt ?? now);
      } catch {
        daysInCare = null;
      }
    }
    return { ...row, daysInCare };
  }));
}));
async function getDeceasedDetail(id: number) {
  const [person] = await db.select().from(s.deceased).where(eq(s.deceased.id, id));
  if (!person) return null;
  const [assignments, releases, kinRows] = await Promise.all([
    db.select({ id: s.storageAssignment.id, category: s.storageAssignment.category, assignedBy: s.storageAssignment.assignedBy, assignedAt: s.storageAssignment.assignedAt, releasedAt: s.storageAssignment.releasedAt }).from(s.storageAssignment).where(eq(s.storageAssignment.deceasedId, id)).orderBy(desc(s.storageAssignment.assignedAt)),
    db.select({
      id: s.releaseRequest.id,
      collectorName: s.releaseRequest.collectorName,
      relationship: s.releaseRequest.relationship,
      phone: s.releaseRequest.phone,
      requestedAt: s.releaseRequest.requestedAt,
      notes: s.releaseRequest.notes,
      status: s.releaseRequest.status,
      completedAt: s.releaseRequest.completedAt,
      daysInCare: s.releaseRequest.daysInCare,
      createdAt: s.releaseRequest.createdAt,
    }).from(s.releaseRequest).where(eq(s.releaseRequest.deceasedId, id)).orderBy(desc(s.releaseRequest.createdAt)),
    db.select({
      fullName: s.nextOfKin.fullName,
      phone: s.nextOfKin.phone,
    }).from(s.nextOfKin).where(eq(s.nextOfKin.deceasedId, id)).orderBy(desc(s.nextOfKin.id)).limit(1),
  ]);
  const completedRelease = releases.find(r => r.status === "Completed");
  let daysInCare: number | null = completedRelease?.daysInCare ?? null;
  if (daysInCare === null) {
    try {
      daysInCare = calculateDaysInCare(person.admissionAt, completedRelease?.completedAt ?? new Date());
    } catch {
      daysInCare = null;
    }
  }
  const kin = kinRows[0];
  return {
    person,
    nextOfKinName: kin?.fullName ?? null,
    nextOfKinContact: kin?.phone ?? null,
    daysInCare,
    assignments,
    releases,
  };
}

api.get("/deceased/:id", permission("deceased:read"), wrap(async (req, res) => {
  const detail = await getDeceasedDetail(idParam(req.params.id));
  if (!detail) return res.status(404).json({ error: "Record not found" });
  res.json({
    ...publicDeceased(detail.person),
    nextOfKinName: detail.nextOfKinName,
    nextOfKinContact: detail.nextOfKinContact,
    daysInCare: detail.daysInCare,
    assignments: detail.assignments,
    releases: detail.releases,
  });
}));

api.get("/deceased/:id/pdf", permission("deceased:read"), wrap(async (req, res) => {
  const detail = await getDeceasedDetail(idParam(req.params.id));
  if (!detail) return res.status(404).json({ error: "Record not found" });
  const [facilitySetting, receiver] = await Promise.all([
    db.select({ value: s.setting.value }).from(s.setting).where(eq(s.setting.key, "facilityName")),
    detail.person.receivedBy
      ? db.select({ name: s.user.name }).from(s.user).where(eq(s.user.id, detail.person.receivedBy))
      : Promise.resolve([]),
  ]);
  const pdf = await buildSingleDeceasedPdf({
    facilityName: facilitySetting[0]?.value || "Selack Mortuary",
    generatedBy: req.actor!.name,
    generatedAt: new Date(),
    record: {
      mortuaryId: detail.person.mortuaryId,
      fullName: detail.person.fullName,
      gender: detail.person.gender,
      age: detail.person.age,
      dateOfDeath: detail.person.dateOfDeath,
      admissionAt: detail.person.admissionAt,
      causeOfDeath: detail.person.causeOfDeath,
      referringInstitution: detail.person.referringInstitution,
      nextOfKinName: detail.nextOfKinName,
      nextOfKinContact: detail.nextOfKinContact,
      receivedBy: receiver[0]?.name ?? null,
      status: detail.person.status,
      daysInCare: detail.daysInCare,
      notes: detail.person.notes,
      createdAt: detail.person.createdAt,
      updatedAt: detail.person.updatedAt,
    },
    assignments: detail.assignments,
    releases: detail.releases,
  });
  res.type("application/pdf").attachment(`morguedesk-${detail.person.mortuaryId}.pdf`).send(pdf);
}));
api.post("/deceased", permission("deceased:write"), wrap(async (req, res) => {
  const body = req.body as Record<string, unknown>;
  const fullName = requiredText(body.fullName, "Full name"), gender = requiredText(body.gender, "Gender");
  const dateOfDeath = requiredText(body.dateOfDeath, "Date of death");
  if (!["Female", "Male", "Other", "Unknown"].includes(gender)) throw Object.assign(new Error("Select a valid gender"), { status: 400 });
  const age = body.age === "" || body.age == null ? null : Number(body.age);
  if (age !== null && (!Number.isInteger(age) || age < 0 || age > 150)) throw Object.assign(new Error("Age must be a whole number between 0 and 150"), { status: 400 });
  if (!validIsoDate(dateOfDeath)) throw Object.assign(new Error("Date of death must be a valid date"), { status: 400 });
  const causeOfDeath = optionalText(body.causeOfDeath, "Cause of death");
  const broughtBy = optionalText(body.broughtBy, "Brought by");
  const referringInstitution = optionalText(body.referringInstitution, "Referring institution");
  const nextOfKinName = optionalText(body.nextOfKinName, "Next of kin name");
  const nextOfKinContact = optionalText(body.nextOfKinContact, "Next of kin contact");
  if ((nextOfKinName && !nextOfKinContact) || (!nextOfKinName && nextOfKinContact)) {
    throw Object.assign(new Error("Provide both next of kin name and contact"), { status: 400 });
  }
  const notes = optionalText(body.notes, "Notes", 2000);
  let storageCategory: "VIP" | "Standard" | null = null;
  if (body.storageCategory !== undefined && body.storageCategory !== "" && body.storageCategory !== null) {
    if (!isStorageCategory(body.storageCategory)) {
      throw Object.assign(new Error("Storage category must be VIP or Standard"), { status: 400 });
    }
    storageCategory = body.storageCategory;
  }
  const result = await db.transaction(async tx => {
    const year = new Date().getFullYear();
    const [seq] = await tx.insert(s.mortuaryCounter).values({ year, lastNumber: 1 }).onConflictDoUpdate({ target: s.mortuaryCounter.year, set: { lastNumber: sql`${s.mortuaryCounter.lastNumber} + 1` } }).returning();
    const [person] = await tx.insert(s.deceased).values({
      mortuaryId: formatMortuaryId(year, seq.lastNumber), fullName, gender,
      age,
      dateOfDeath, causeOfDeath,
      broughtBy, referringInstitution,
      receivedBy: req.actor!.id, notes,
    }).returning();
    if (nextOfKinName && nextOfKinContact) {
      await tx.insert(s.nextOfKin).values({
        deceasedId: person.id,
        fullName: nextOfKinName,
        relationship: "Next of kin",
        phone: nextOfKinContact,
      });
    }
    if (storageCategory) {
      const [assignment] = await tx.insert(s.storageAssignment).values({
        deceasedId: person.id,
        category: storageCategory,
        assignedBy: req.actor!.id,
      }).returning();
      await tx.insert(s.auditLog).values(auditEntry(req, "storage.assign", "storage_assignment", assignment.id, { deceasedId: person.id, category: storageCategory }));
    }
    await tx.insert(s.auditLog).values(auditEntry(req, "deceased.register", "deceased", person.id, { mortuaryId: person.mortuaryId }));
    return person;
  });
  res.status(201).json({ ...publicDeceased(result), nextOfKinName, nextOfKinContact, storageCategory });
}));
api.patch("/deceased/:id", permission("deceased:write"), wrap(async (req, res) => {
  const id = idParam(req.params.id), body = req.body as Record<string, unknown>;
  const allowed = ["fullName", "gender", "age", "dateOfDeath", "causeOfDeath", "broughtBy", "referringInstitution", "notes"] as const;
  const changes: Record<string, unknown> = {};
  for (const key of allowed) if (body[key] !== undefined) {
    const value = body[key] === "" ? null : body[key];
    if (key === "fullName") changes[key] = requiredText(value, "Full name");
    else if (key === "gender") {
      if (typeof value !== "string" || !["Female", "Male", "Other", "Unknown"].includes(value)) throw Object.assign(new Error("Select a valid gender"), { status: 400 });
      changes[key] = value;
    } else if (key === "age" && value !== null) {
      const age = Number(value);
      if (!Number.isInteger(age) || age < 0 || age > 150) throw Object.assign(new Error("Age must be a whole number between 0 and 150"), { status: 400 });
      changes[key] = age;
    } else if (key === "dateOfDeath" && value !== null) {
      if (typeof value !== "string" || !validIsoDate(value)) throw Object.assign(new Error(`${key} must be a valid date`), { status: 400 });
      changes[key] = value;
    } else if (value === null && key === "dateOfDeath") throw Object.assign(new Error("Date of death is required"), { status: 400 });
    else if (key === "notes") changes[key] = optionalText(value, "Notes", 2000);
    else changes[key] = optionalText(value, key);
  }
  const hasKinUpdate = body.nextOfKinName !== undefined || body.nextOfKinContact !== undefined;
  const nextOfKinName = hasKinUpdate ? optionalText(body.nextOfKinName, "Next of kin name") : null;
  const nextOfKinContact = hasKinUpdate ? optionalText(body.nextOfKinContact, "Next of kin contact") : null;
  if (hasKinUpdate && ((nextOfKinName && !nextOfKinContact) || (!nextOfKinName && nextOfKinContact))) {
    throw Object.assign(new Error("Provide both next of kin name and contact"), { status: 400 });
  }
  if (Object.keys(changes).length === 0 && !hasKinUpdate) throw Object.assign(new Error("Provide at least one field to update"), { status: 400 });
  const updated = await db.transaction(async tx => {
    const [old] = await tx.select({ id: s.deceased.id }).from(s.deceased).where(eq(s.deceased.id, id));
    if (!old) throw Object.assign(new Error("Record not found"), { status: 404 });
    const [record] = Object.keys(changes).length > 0
      ? await tx.update(s.deceased).set({ ...changes, updatedAt: new Date() }).where(eq(s.deceased.id, id)).returning()
      : await tx.update(s.deceased).set({ updatedAt: new Date() }).where(eq(s.deceased.id, id)).returning();
    if (hasKinUpdate) {
      const [existingKin] = await tx.select({ id: s.nextOfKin.id }).from(s.nextOfKin).where(eq(s.nextOfKin.deceasedId, id)).orderBy(desc(s.nextOfKin.id)).limit(1);
      if (nextOfKinName && nextOfKinContact) {
        if (existingKin) {
          await tx.update(s.nextOfKin).set({ fullName: nextOfKinName, phone: nextOfKinContact }).where(eq(s.nextOfKin.id, existingKin.id));
        } else {
          await tx.insert(s.nextOfKin).values({ deceasedId: id, fullName: nextOfKinName, relationship: "Next of kin", phone: nextOfKinContact });
        }
      } else if (existingKin) {
        await tx.delete(s.nextOfKin).where(eq(s.nextOfKin.deceasedId, id));
      }
    }
    const changedFields = [
      ...Object.keys(changes),
      ...(hasKinUpdate ? ["nextOfKinName", "nextOfKinContact"] : []),
    ];
    await tx.insert(s.auditLog).values(auditEntry(req, "deceased.update", "deceased", id, { changedFields }));
    return record;
  });
  res.json({ ...publicDeceased(updated), ...(hasKinUpdate ? { nextOfKinName, nextOfKinContact } : {}) });
}));
api.delete("/deceased/:id", permission("deceased:delete"), wrap(async (req, res) => {
  const id = idParam(req.params.id);
  await db.transaction(async tx => {
    const [existing] = await tx.select({ id: s.deceased.id, mortuaryId: s.deceased.mortuaryId }).from(s.deceased).where(eq(s.deceased.id, id));
    if (!existing) throw Object.assign(new Error("Record not found"), { status: 404 });
    await tx.delete(s.storageAssignment).where(eq(s.storageAssignment.deceasedId, id));
    await tx.delete(s.releaseRequest).where(eq(s.releaseRequest.deceasedId, id));
    await tx.delete(s.deceased).where(eq(s.deceased.id, id));
    await tx.insert(s.auditLog).values(auditEntry(req, "deceased.delete", "deceased", id, { mortuaryId: existing.mortuaryId }));
  });
  res.status(204).end();
}));

api.get("/storage", permission("storage:read"), wrap(async (_req, res) => {
  const [current, history] = await Promise.all([
    db.select({
      assignment: { id: s.storageAssignment.id, deceasedId: s.storageAssignment.deceasedId, category: s.storageAssignment.category, assignedAt: s.storageAssignment.assignedAt, releasedAt: s.storageAssignment.releasedAt },
      deceased: { id: s.deceased.id, mortuaryId: s.deceased.mortuaryId, fullName: s.deceased.fullName },
    }).from(s.storageAssignment).innerJoin(s.deceased, eq(s.storageAssignment.deceasedId, s.deceased.id)).where(isNull(s.storageAssignment.releasedAt)),
    db.select({
      id: s.storageAssignment.id,
      category: s.storageAssignment.category,
      assignedAt: s.storageAssignment.assignedAt,
      releasedAt: s.storageAssignment.releasedAt,
      mortuaryId: s.deceased.mortuaryId,
    }).from(s.storageAssignment).innerJoin(s.deceased, eq(s.storageAssignment.deceasedId, s.deceased.id)).orderBy(desc(s.storageAssignment.assignedAt)).limit(100),
  ]);
  res.json({ current, history });
}));
api.post("/storage/assign", permission("storage:manage"), wrap(async (req, res) => {
  const body = req.body as Record<string, unknown>, deceasedId = Number(body.deceasedId), category = body.category;
  if (!Number.isSafeInteger(deceasedId) || deceasedId < 1) throw Object.assign(new Error("Valid deceasedId required"), { status: 400 });
  if (!isStorageCategory(category)) throw Object.assign(new Error("Category must be VIP or Standard"), { status: 400 });
  const assignment = await db.transaction(async tx => {
    await tx.execute(sql`select pg_advisory_xact_lock(892421, ${deceasedId})`);
    const [person] = await tx.select().from(s.deceased).where(eq(s.deceased.id, deceasedId));
    if (!person || person.status !== "Stored") throw Object.assign(new Error("Only currently stored persons can be assigned a category"), { status: 400 });
    await tx.update(s.storageAssignment).set({ releasedAt: new Date() }).where(and(eq(s.storageAssignment.deceasedId, deceasedId), isNull(s.storageAssignment.releasedAt)));
    const [created] = await tx.insert(s.storageAssignment).values({ deceasedId, category, assignedBy: req.actor!.id }).returning();
    await tx.insert(s.auditLog).values(auditEntry(req, "storage.assign", "storage_assignment", created.id, { deceasedId, category }));
    return created;
  });
  res.status(201).json(assignment);
}));

api.get("/releases", permission("deceased:read"), wrap(async (req, res) => {
  const { limit, offset } = paginationParams(req.query);
  const rows = await db.select({
    release: {
      id: s.releaseRequest.id,
      deceasedId: s.releaseRequest.deceasedId,
      collectorName: s.releaseRequest.collectorName,
      relationship: s.releaseRequest.relationship,
      phone: s.releaseRequest.phone,
      requestedAt: s.releaseRequest.requestedAt,
      notes: s.releaseRequest.notes,
      status: s.releaseRequest.status,
      completedAt: s.releaseRequest.completedAt,
      daysInCare: s.releaseRequest.daysInCare,
      createdAt: s.releaseRequest.createdAt,
    },
    person: { id: s.deceased.id, fullName: s.deceased.fullName, mortuaryId: s.deceased.mortuaryId },
    requester: s.user.name,
  }).from(s.releaseRequest).innerJoin(s.deceased, eq(s.releaseRequest.deceasedId, s.deceased.id)).leftJoin(s.user, eq(s.releaseRequest.requestedBy, s.user.id)).orderBy(desc(s.releaseRequest.createdAt)).limit(limit).offset(offset);
  res.json(rows);
}));
api.post("/releases", permission("release:complete"), wrap(async (req, res) => {
  const b = req.body as Record<string, unknown>, deceasedId = Number(b.deceasedId);
  if (!Number.isSafeInteger(deceasedId) || deceasedId < 1) throw Object.assign(new Error("Select a valid deceased person"), { status: 400 });
  if (b.notes !== undefined && b.notes !== null && typeof b.notes !== "string") {
    throw Object.assign(new Error("Notes must be text"), { status: 400 });
  }
  if (typeof b.notes === "string" && b.notes.length > 2000) {
    throw Object.assign(new Error("Notes must be at most 2000 characters"), { status: 400 });
  }
  const notes = typeof b.notes === "string" ? b.notes.trim() || null : null;
  const result = await db.transaction(async tx => {
    await tx.execute(sql`select pg_advisory_xact_lock(892421, ${deceasedId})`);
    const [person] = await tx.select().from(s.deceased).where(eq(s.deceased.id, deceasedId)).for("update");
    if (!person || person.status !== "Stored") throw Object.assign(new Error("Only currently stored persons can be released"), { status: 409 });
    const completedAt = new Date();
    let daysInCare: number;
    try {
      daysInCare = calculateDaysInCare(person.admissionAt, completedAt);
    } catch (error) {
      if (error instanceof RangeError) throw Object.assign(error, { status: 409 });
      throw error;
    }
    await tx.update(s.deceased).set({ status: "Released", updatedAt: completedAt }).where(eq(s.deceased.id, deceasedId));
    await tx.update(s.storageAssignment).set({ releasedAt: completedAt }).where(and(eq(s.storageAssignment.deceasedId, deceasedId), isNull(s.storageAssignment.releasedAt)));
    await tx.update(s.releaseRequest)
      .set({ status: "Cancelled" })
      .where(and(
        eq(s.releaseRequest.deceasedId, deceasedId),
        or(eq(s.releaseRequest.status, "Pending"), eq(s.releaseRequest.status, "Approved")),
      ));
    const [created] = await tx.insert(s.releaseRequest).values({
      deceasedId,
      collectorName: requiredText(b.collectorName, "Collector name"),
      relationship: requiredText(b.relationship, "Relationship"),
      phone: requiredText(b.phone, "Phone"),
      identification: null,
      requestedAt: completedAt,
      notes,
      requestedBy: req.actor!.id,
      status: "Completed",
      completedAt,
      daysInCare,
    }).returning();
    await tx.insert(s.auditLog).values(auditEntry(req, "release.complete", "release_request", created.id));
    return created;
  });
  res.status(201).json({
    id: result.id,
    deceasedId: result.deceasedId,
    collectorName: result.collectorName,
    relationship: result.relationship,
    phone: result.phone,
    requestedAt: result.requestedAt,
    notes: result.notes,
    status: result.status,
    completedAt: result.completedAt,
    daysInCare: result.daysInCare,
    createdAt: result.createdAt,
  });
}));

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadRoot),
  filename: (_req, _file, cb) => cb(null, randomUUID()),
});
const logoUploader = multer({ storage, limits: { fileSize: 2 * 1024 * 1024, files: 1 }, fileFilter: (_req, file, cb) => cb(null, ["image/jpeg", "image/png"].includes(file.mimetype)) });

api.get("/reports", permission("reports:read"), wrap(async (req, res) => {
  const { from, to } = reportRange(req.query);
  res.json(await buildReportData(from, to));
}));
api.get("/records.pdf", permission("reports:read"), wrap(async (req, res) => {
  const [facilitySetting] = await db.select({ value: s.setting.value }).from(s.setting).where(eq(s.setting.key, "facilityName"));
  const rows = await db.select({
    mortuaryId: s.deceased.mortuaryId,
    fullName: s.deceased.fullName,
    gender: s.deceased.gender,
    age: s.deceased.age,
    dateOfDeath: s.deceased.dateOfDeath,
    admissionAt: s.deceased.admissionAt,
    causeOfDeath: s.deceased.causeOfDeath,
    broughtBy: s.deceased.broughtBy,
    referringInstitution: s.deceased.referringInstitution,
    receivedBy: s.user.name,
    notes: s.deceased.notes,
    status: s.deceased.status,
    createdAt: s.deceased.createdAt,
    updatedAt: s.deceased.updatedAt,
  }).from(s.deceased).leftJoin(s.user, eq(s.deceased.receivedBy, s.user.id)).orderBy(desc(s.deceased.createdAt));
  const pdf = await buildDeceasedRegisterPdf({
    facilityName: facilitySetting?.value || "Selack Mortuary",
    generatedBy: req.actor!.name,
    generatedAt: new Date(),
    records: rows,
  });
  res.type("application/pdf").attachment("morguedesk-all-records.pdf").send(pdf);
}));
api.get("/reports.pdf", permission("reports:read"), wrap(async (req, res) => {
  const { from, to } = reportRange(req.query);
  const report = await buildReportData(from, to);
  const pdf = await buildOperationalReportPdf({
    facilityName: report.facilityName,
    generatedBy: req.actor!.name,
    generatedAt: new Date(),
    from,
    to,
    totals: {
      admissions: report.admissions,
      stored: report.stored,
      released: report.released,
      vipAssignments: report.vipAssignments,
      standardAssignments: report.standardAssignments,
      completedReleases: report.completedReleases,
    },
    records: report.records.map(record => ({
      mortuaryId: record.mortuaryId,
      fullName: record.fullName,
      gender: record.gender,
      age: record.age,
      dateOfDeath: record.dateOfDeath,
      admissionAt: record.admissionAt,
      status: record.status,
    })),
  });
  res.type("application/pdf").attachment("morguedesk-operational-report.pdf").send(pdf);
}));
api.get("/reports.csv", permission("reports:read"), wrap(async (req, res) => {
  const { from, to } = reportRange(req.query);
  const rows = await db.select().from(s.deceased).where(and(sql`${s.deceased.admissionAt} >= ${from}`, sql`${s.deceased.admissionAt} <= ${to}`)).orderBy(desc(s.deceased.createdAt));
  const csv = ["Mortuary ID,Full name,Gender,Age,Date of death,Admission date,Status", ...rows.map(x => [x.mortuaryId, x.fullName, x.gender, x.age ?? "", x.dateOfDeath, x.admissionAt.toISOString(), x.status].map(csvCell).join(","))].join("\r\n");
  res.type("text/csv").attachment("morguedesk-report.csv").send(csv);
}));

api.get("/employees", permission("employees:manage"), wrap(async (_req, res) => res.json(await db.select({ id: s.user.id, name: s.user.name, email: s.user.email, role: s.user.role, active: s.user.active, createdAt: s.user.createdAt }).from(s.user).orderBy(s.user.name))));
api.post("/employees", permission("employees:manage"), wrap(async (req, res) => {
  const b = req.body as Record<string, unknown>, role = b.role;
  if (!isRole(role)) throw Object.assign(new Error("Role must be Administrator or Staff"), { status: 400 });
  const email = requiredText(b.email, "Email").toLowerCase(), password = b.password;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw Object.assign(new Error("Enter a valid email address"), { status: 400 });
  if (typeof password !== "string" || password.length < 6) throw Object.assign(new Error("Password must be at least 6 characters"), { status: 400 });
  const newUser = await provisionUser(
    { name: requiredText(b.name, "Name"), email, password, role },
    (created, writeAudit) => writeAudit(auditEntry(req, "employee.create", "user", created.id, { role })),
  );
  res.status(201).json({ id: newUser.id, email, role });
}));
api.patch("/employees/:id", permission("employees:manage"), wrap(async (req, res) => {
  const id = req.params.id, b = req.body as Record<string, unknown>;
  if (id === req.actor!.id && b.active === false) return res.status(409).json({ error: "You cannot deactivate your own account" });
  const updates: Partial<typeof s.user.$inferInsert> = {};
  if (b.name !== undefined) updates.name = requiredText(b.name, "Name");
  if (b.role !== undefined) { if (!isRole(b.role)) throw Object.assign(new Error("Invalid role"), { status: 400 }); updates.role = b.role; }
  if (b.active !== undefined) { if (typeof b.active !== "boolean") throw Object.assign(new Error("Active must be a boolean"), { status: 400 }); updates.active = b.active; }
  if (Object.keys(updates).length === 0) throw Object.assign(new Error("Provide at least one field to update"), { status: 400 });
  updates.updatedAt = new Date();
  await db.transaction(async tx => {
    await tx.execute(sql`select pg_advisory_xact_lock(892423, 1)`);
    const [target] = await tx.select().from(s.user).where(eq(s.user.id, id)).for("update");
    if (!target) throw Object.assign(new Error("Employee not found"), { status: 404 });
    const demotingOrDeactivatingAdmin = target.role === "Administrator" && ((updates.role !== undefined && updates.role !== "Administrator") || updates.active === false);
    if (demotingOrDeactivatingAdmin) {
      const activeAdmins = await tx.select({ count: sql<number>`count(*)::int` }).from(s.user).where(and(eq(s.user.role, "Administrator"), eq(s.user.active, true)));
      if ((activeAdmins[0]?.count ?? 0) <= 1) throw Object.assign(new Error("The facility must retain at least one active administrator"), { status: 409 });
    }
    await tx.update(s.user).set(updates).where(eq(s.user.id, id)).returning();
    await tx.insert(s.auditLog).values(auditEntry(req, b.active === false ? "employee.deactivate" : "employee.update", "user", id, { changedFields: Object.keys(updates) }));
  });
  res.json({ ok: true });
}));
api.get("/audit", permission("audit:read"), wrap(async (_req, res) => {
  res.json(await db.select({
    log: { id: s.auditLog.id, action: s.auditLog.action, entity: s.auditLog.entity, entityId: s.auditLog.entityId, createdAt: s.auditLog.createdAt },
    employee: s.user.name,
  }).from(s.auditLog).leftJoin(s.user, eq(s.auditLog.userId, s.user.id)).orderBy(desc(s.auditLog.createdAt)).limit(500));
}));
api.get("/settings", permission("settings:manage"), wrap(async (_req, res) => {
  const rows = await db.select().from(s.setting);
  res.json({ facilityName: "Selack Mortuary", ...Object.fromEntries(rows.map(x => [x.key, x.value])) });
}));
api.put("/settings", permission("settings:manage"), wrap(async (req, res) => {
  const body = req.body as Record<string, unknown>;
  const allowed = ["facilityName", "facilityInfo", "preferences"];
  const updates: Array<[string, string]> = [];
  for (const [key, val] of Object.entries(body)) {
    if (!allowed.includes(key) || typeof val !== "string" || val.length > 2000) throw Object.assign(new Error("Invalid setting"), { status: 400 });
    updates.push([key, val]);
  }
  await db.transaction(async tx => {
    for (const [key, value] of updates) {
      await tx.insert(s.setting).values({ key, value, updatedBy: req.actor!.id }).onConflictDoUpdate({ target: s.setting.key, set: { value, updatedBy: req.actor!.id, updatedAt: new Date() } });
    }
    await tx.insert(s.auditLog).values(auditEntry(req, "settings.update", "setting", undefined, { changedFields: updates.map(([key]) => key) }));
  });
  res.json({ ok: true });
}));
api.post("/settings/logo", permission("settings:manage"), logoUploader.single("file") as unknown as import("express").RequestHandler, wrap(async (req, res) => {
  if (!req.file) return res.status(400).json({ error: "Select a PNG or JPEG logo (2 MB max)" });
  const file = req.file;
  const valid = await hasValidFileSignature(file.path, file.mimetype);
  if (!valid) { await unlink(file.path).catch(() => undefined); return res.status(400).json({ error: "Image content does not match the selected type" }); }
  let previous: string | undefined;
  try {
    previous = await db.transaction(async tx => {
      const [oldLogo] = await tx.select().from(s.setting).where(eq(s.setting.key, "facilityLogo"));
      await tx.insert(s.setting).values({ key: "facilityLogo", value: file.filename, updatedBy: req.actor!.id }).onConflictDoUpdate({ target: s.setting.key, set: { value: file.filename, updatedBy: req.actor!.id, updatedAt: new Date() } });
      await tx.insert(s.setting).values({ key: "facilityLogoType", value: file.mimetype, updatedBy: req.actor!.id }).onConflictDoUpdate({ target: s.setting.key, set: { value: file.mimetype, updatedBy: req.actor!.id, updatedAt: new Date() } });
      await tx.insert(s.auditLog).values(auditEntry(req, "settings.logo.update", "setting", "facilityLogo"));
      return oldLogo?.value;
    });
  } catch (error) {
    await unlink(file.path).catch(() => undefined);
    throw error;
  }
  if (previous) await unlink(path.resolve(uploadRoot, previous)).catch(() => undefined);
  res.json({ ok: true, logo: "/api/facility/logo" });
}));

export default api;
