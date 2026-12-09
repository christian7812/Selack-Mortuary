import type React from "react";

const TIMESTAMP_FIELDS = new Set([
  "createdAt",
  "updatedAt",
  "admissionAt",
  "scheduledAt",
  "performedAt",
  "requestedAt",
  "completedAt",
  "assignedAt",
  "releasedAt",
]);

export function formatDateTime(value: unknown): string {
  if (value === null || value === undefined || value === "") return "—";
  const date = new Date(String(value));
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

export function formatDate(value: unknown): string {
  if (value === null || value === undefined || value === "") return "—";
  const raw = String(value);
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    const [year, month, day] = raw.split("-").map(Number);
    return new Date(year, month - 1, day).toLocaleDateString(undefined, {
      dateStyle: "medium",
    });
  }
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) return raw;
  return date.toLocaleDateString(undefined, { dateStyle: "medium" });
}

export function fieldLabel(value: string): string {
  return value.replace(/([A-Z])/g, " $1").replace(/^./, (x) => x.toUpperCase());
}

export function displayValue(value: unknown, field?: string): React.ReactNode {
  if (value === null || value === undefined || value === "") return "—";
  if (field === "daysInCare" && typeof value === "number") return `${value} ${value === 1 ? "day" : "days"}`;
  if (field === "dateOfDeath") return formatDate(value);
  if (field && TIMESTAMP_FIELDS.has(field)) return formatDateTime(value);
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}
