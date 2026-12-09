import { sql } from "drizzle-orm";
import { pgTable, text, timestamp, boolean, integer, date, jsonb, serial, uniqueIndex, index, check } from "drizzle-orm/pg-core";

export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  role: text("role").notNull().default("Staff"),
  active: boolean("active").notNull().default(true),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (t) => [check("user_role_check", sql`${t.role} in ('Administrator', 'Staff')`)]);
export const session = pgTable("session", {
  id: text("id").primaryKey(), expiresAt: timestamp("expires_at").notNull(), token: text("token").notNull().unique(),
  createdAt: timestamp("created_at").notNull().defaultNow(), updatedAt: timestamp("updated_at").notNull().defaultNow(),
  ipAddress: text("ip_address"), userAgent: text("user_agent"), userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
});
export const account = pgTable("account", {
  id: text("id").primaryKey(), accountId: text("account_id").notNull(), providerId: text("provider_id").notNull(),
  userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }), accessToken: text("access_token"),
  refreshToken: text("refresh_token"), idToken: text("id_token"), accessTokenExpiresAt: timestamp("access_token_expires_at"),
  refreshTokenExpiresAt: timestamp("refresh_token_expires_at"), scope: text("scope"), password: text("password"),
  createdAt: timestamp("created_at").notNull().defaultNow(), updatedAt: timestamp("updated_at").notNull().defaultNow(),
});
export const verification = pgTable("verification", {
  id: text("id").primaryKey(), identifier: text("identifier").notNull(), value: text("value").notNull(),
  expiresAt: timestamp("expires_at").notNull(), createdAt: timestamp("created_at").defaultNow(), updatedAt: timestamp("updated_at").defaultNow(),
});
export const deceased = pgTable("deceased", {
  id: serial("id").primaryKey(), mortuaryId: text("mortuary_id").notNull().unique(), fullName: text("full_name").notNull(),
  gender: text("gender").notNull(), age: integer("age"), dateOfDeath: date("date_of_death").notNull(),
  placeOfDeath: text("place_of_death"), causeOfDeath: text("cause_of_death"), admissionAt: timestamp("admission_at").notNull().defaultNow(),
  broughtBy: text("brought_by"), referringInstitution: text("referring_institution"), receivedBy: text("received_by").references(() => user.id),
  initialCondition: text("initial_condition"), notes: text("notes"), status: text("status").notNull().default("Stored"),
  createdAt: timestamp("created_at").notNull().defaultNow(), updatedAt: timestamp("updated_at").notNull().defaultNow(),
});
export const mortuaryCounter = pgTable("mortuary_counter", {
  year: integer("year").primaryKey(),
  lastNumber: integer("last_number").notNull().default(0),
});
export const nextOfKin = pgTable("next_of_kin", {
  id: serial("id").primaryKey(), deceasedId: integer("deceased_id").notNull().references(() => deceased.id, { onDelete: "cascade" }),
  fullName: text("full_name").notNull(), relationship: text("relationship").notNull(), phone: text("phone").notNull(),
  alternatePhone: text("alternate_phone"), email: text("email"), address: text("address"), notes: text("notes"), createdAt: timestamp("created_at").defaultNow(),
});
export const storageSpace = pgTable("storage_space", {
  id: serial("id").primaryKey(), code: text("code").notNull().unique(), category: text("category").notNull(),
  location: text("location"), active: boolean("active").notNull().default(true), createdAt: timestamp("created_at").defaultNow(),
});
export const storageAssignment = pgTable("storage_assignment", {
  id: serial("id").primaryKey(), deceasedId: integer("deceased_id").notNull().references(() => deceased.id),
  category: text("category").notNull(), spaceId: integer("space_id").references(() => storageSpace.id),
  assignedBy: text("assigned_by").notNull().references(() => user.id),
  assignedAt: timestamp("assigned_at").notNull().defaultNow(), releasedAt: timestamp("released_at"),
}, (t) => [uniqueIndex("one_current_space").on(t.spaceId).where(sql`released_at IS NULL`), uniqueIndex("one_space_per_deceased").on(t.deceasedId).where(sql`released_at IS NULL`)]);
export const preservation = pgTable("preservation", {
  id: serial("id").primaryKey(), deceasedId: integer("deceased_id").notNull().references(() => deceased.id, { onDelete: "cascade" }),
  activity: text("activity").notNull(), scheduledAt: timestamp("scheduled_at"), performedAt: timestamp("performed_at"),
  performedBy: text("performed_by").references(() => user.id), notes: text("notes"), status: text("status").notNull().default("Scheduled"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});
export const releaseRequest = pgTable("release_request", {
  id: serial("id").primaryKey(), deceasedId: integer("deceased_id").notNull().references(() => deceased.id),
  collectorName: text("collector_name").notNull(), relationship: text("relationship").notNull(), phone: text("phone").notNull(),
  identification: text("identification"), requestedAt: timestamp("requested_at").notNull(),
  notes: text("notes"), status: text("status").notNull().default("Pending"), requestedBy: text("requested_by").notNull().references(() => user.id),
  reviewedBy: text("reviewed_by").references(() => user.id), reviewedAt: timestamp("reviewed_at"), reviewNotes: text("review_notes"),
  completedAt: timestamp("completed_at"), daysInCare: integer("days_in_care"), createdAt: timestamp("created_at").notNull().defaultNow(),
}, (t) => [index("release_status_idx").on(t.status), uniqueIndex("one_active_release_per_deceased").on(t.deceasedId).where(sql`${t.status} in ('Pending', 'Approved')`)]);
export const document = pgTable("document", {
  id: serial("id").primaryKey(), deceasedId: integer("deceased_id").notNull().references(() => deceased.id, { onDelete: "cascade" }),
  releaseId: integer("release_id").references(() => releaseRequest.id, { onDelete: "cascade" }),
  originalName: text("original_name").notNull(), storedName: text("stored_name").notNull().unique(), mimeType: text("mime_type").notNull(),
  size: integer("size").notNull(), uploadedBy: text("uploaded_by").notNull().references(() => user.id), createdAt: timestamp("created_at").defaultNow(),
});
export const auditLog = pgTable("audit_log", {
  id: serial("id").primaryKey(), userId: text("user_id").references(() => user.id), action: text("action").notNull(),
  entity: text("entity").notNull(), entityId: text("entity_id"), details: jsonb("details"), ipAddress: text("ip_address"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (t) => [index("audit_created_idx").on(t.createdAt)]);
export const backup = pgTable("backup", {
  id: serial("id").primaryKey(), filename: text("filename").notNull().unique(), status: text("status").notNull(),
  initiatedBy: text("initiated_by").references(() => user.id), details: text("details"), createdAt: timestamp("created_at").notNull().defaultNow(),
});
export const setting = pgTable("setting", { key: text("key").primaryKey(), value: text("value").notNull(), updatedAt: timestamp("updated_at").notNull().defaultNow(), updatedBy: text("updated_by").references(() => user.id) });
export const loginSlide = pgTable("login_slide", {
  id: serial("id").primaryKey(),
  imagePath: text("image_path").notNull(),
  altText: text("alt_text").notNull(),
  label: text("label").notNull(),
  title: text("title").notNull(),
  description: text("description").notNull(),
  sortOrder: integer("sort_order").notNull().default(0),
  active: boolean("active").notNull().default(true),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (t) => [index("login_slide_active_order_idx").on(t.active, t.sortOrder)]);
