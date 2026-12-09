import express from "express";
import { existsSync } from "node:fs";
import path from "node:path";
import { eq, or } from "drizzle-orm";
import { db, pool } from "../db.js";
import * as s from "../schema.js";
import { uploadRoot } from "../lib/paths.js";
import { wrap } from "./shared.js";

const publicRoutes = express.Router();
publicRoutes.get("/health", wrap(async (_req, res) => {
  await pool.query("select 1");
  res.json({ status: "ok", database: "ok" });
}));
publicRoutes.get("/facility", wrap(async (_req, res) => {
  const rows = await db.select().from(s.setting).where(or(eq(s.setting.key, "facilityName"), eq(s.setting.key, "facilityLogo")));
  const values = Object.fromEntries(rows.map(row => [row.key, row.value]));
  res.json({ name: values.facilityName ?? "Selack Mortuary", logo: values.facilityLogo ? "/api/facility/logo" : null });
}));
publicRoutes.get("/login-slides", wrap(async (_req, res) => {
  const slides = await db.select({
    id: s.loginSlide.id,
    imagePath: s.loginSlide.imagePath,
    altText: s.loginSlide.altText,
    label: s.loginSlide.label,
    title: s.loginSlide.title,
    description: s.loginSlide.description,
  }).from(s.loginSlide).where(eq(s.loginSlide.active, true)).orderBy(s.loginSlide.sortOrder, s.loginSlide.id);
  res.json(slides);
}));
publicRoutes.get("/facility/logo", wrap(async (_req, res) => {
  const [logo] = await db.select().from(s.setting).where(eq(s.setting.key, "facilityLogo"));
  if (!logo) return res.sendStatus(404);
  const file = path.resolve(uploadRoot, logo.value);
  if (!file.startsWith(`${uploadRoot}${path.sep}`) || !existsSync(file)) return res.sendStatus(404);
  const [type] = await db.select().from(s.setting).where(eq(s.setting.key, "facilityLogoType"));
  res.setHeader("Cache-Control", "no-cache");
  res.type(type?.value ?? "image/jpeg").sendFile(file, { dotfiles: "deny" });
}));

export default publicRoutes;
