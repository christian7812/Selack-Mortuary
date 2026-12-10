const DAY_MS = 24 * 60 * 60 * 1000;

export function calculateDaysInCare(admittedAt: Date, collectedAt: Date): number {
  const admittedMs = admittedAt.getTime();
  const collectedMs = collectedAt.getTime();
  if (!Number.isFinite(admittedMs) || !Number.isFinite(collectedMs)) {
    throw new TypeError("Admission and collection dates must be valid");
  }
  if (collectedMs < admittedMs) {
    throw new RangeError("Collection date cannot be before admission date");
  }
  return Math.floor((collectedMs - admittedMs) / DAY_MS) + 1;
}
