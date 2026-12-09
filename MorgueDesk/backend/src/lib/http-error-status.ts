function isHttpErrorStatus(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 400 && value <= 599;
}

export function getHttpErrorStatus(error: unknown): number {
  if (typeof error !== "object" || error === null) return 500;
  const fields = error as Record<string, unknown>;
  if (isHttpErrorStatus(fields.status)) return fields.status;
  if (isHttpErrorStatus(fields.statusCode)) return fields.statusCode;
  if (fields.name === "MulterError" && typeof fields.code === "string" && fields.code.startsWith("LIMIT_")) {
    return fields.code === "LIMIT_FILE_SIZE" ? 413 : 400;
  }
  const causeCode = typeof fields.cause === "object" && fields.cause !== null && "code" in fields.cause
    ? (fields.cause as Record<string, unknown>).code
    : undefined;
  const code = typeof fields.code === "string" ? fields.code : typeof causeCode === "string" ? causeCode : undefined;
  if (code === "ENOENT") return 404;
  if (code === "23505") return 409;
  if (code === "22P02" || code === "23503") return 400;
  return 500;
}
