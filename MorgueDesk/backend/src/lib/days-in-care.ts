const DAY_MS = 24 * 60 * 60 * 1000;

function utcDay(date: Date): number {
  if (!Number.isFinite(date.getTime())) throw new TypeError("Admission and collection dates must be valid");
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()) / DAY_MS;
}

export function calculateDaysInCare(admittedAt: Date, collectedAt: Date): number {
  const admittedDay = utcDay(admittedAt);
  const collectedDay = utcDay(collectedAt);
  if (collectedDay < admittedDay) throw new RangeError("Collection date cannot be before admission date");
  return collectedDay - admittedDay + 1;
}
