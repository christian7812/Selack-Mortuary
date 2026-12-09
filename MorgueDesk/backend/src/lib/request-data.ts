function invalidDateRange(): never {
  throw Object.assign(new Error("Enter a valid date range"), { status: 400 });
}

function isValidIsoDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function parseReportDate(value: unknown, endOfDay = false) {
  if (typeof value !== "string" || !value) return invalidDateRange();
  if (!/^\d{4}-\d{2}-\d{2}(?:T.*)?$/.test(value)) return invalidDateRange();
  const datePart = value.slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(value) || /^\d{4}-\d{2}-\d{2}T/.test(value)) {
    if (!isValidIsoDate(datePart)) return invalidDateRange();
  }
  const normalized = endOfDay && /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? `${value}T23:59:59.999Z`
    : value;
  const date = new Date(normalized);
  if (!Number.isFinite(date.getTime())) return invalidDateRange();
  return date;
}

export function reportRange(query: { from?: unknown; to?: unknown }) {
  const from = query.from === undefined
    ? new Date("2000-01-01T00:00:00.000Z")
    : parseReportDate(query.from);
  const to = query.to === undefined
    ? new Date()
    : parseReportDate(query.to, true);
  if (from > to) return invalidDateRange();
  return { from, to };
}

export function csvCell(value: unknown) {
  const raw = String(value ?? "");
  const safe = /^[\s\uFEFF]*[=+\-@]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replaceAll('"', '""')}"`;
}

export function requiredText(value: unknown, label: string) {
  if (typeof value !== "string" || !value.trim() || value.trim().length > 200) {
    throw Object.assign(new Error(`${label} is required and must be at most 200 characters`), { status: 400 });
  }
  return value.trim();
}

export function optionalText(value: unknown, label: string, maxLength = 500) {
  if (value === undefined || value === null || value === "") return null;
  if (typeof value !== "string") throw Object.assign(new Error(`${label} must be text`), { status: 400 });
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (trimmed.length > maxLength) {
    throw Object.assign(new Error(`${label} must be at most ${maxLength} characters`), { status: 400 });
  }
  return trimmed;
}

export function validDate(value: unknown, label: string) {
  if (typeof value !== "string" || !value.trim()) {
    throw Object.assign(new Error(`${label} must be a valid date`), { status: 400 });
  }
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) throw Object.assign(new Error(`${label} must be a valid date`), { status: 400 });
  return date;
}

export function validIsoDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

export function idParam(value: string) {
  const id = Number(value);
  if (!Number.isSafeInteger(id) || id < 1) throw Object.assign(new Error("Invalid record ID"), { status: 400 });
  return id;
}

export function paginationParams(query: { limit?: unknown; offset?: unknown }, defaultLimit = 300, maxLimit = 500) {
  const rawLimit = query.limit === undefined ? defaultLimit : Number(query.limit);
  const rawOffset = query.offset === undefined ? 0 : Number(query.offset);
  const limit = Number.isInteger(rawLimit) && rawLimit >= 1 ? Math.min(rawLimit, maxLimit) : defaultLimit;
  const offset = Number.isInteger(rawOffset) && rawOffset >= 0 ? rawOffset : 0;
  return { limit, offset };
}
