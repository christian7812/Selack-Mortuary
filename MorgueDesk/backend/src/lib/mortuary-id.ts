export function formatMortuaryId(year: number, number: number): string {
  if (!Number.isInteger(year) || year < 2000 || !Number.isInteger(number) || number < 1) throw new Error("Invalid ID sequence");
  return `MD-${year}-${String(number).padStart(4, "0")}`;
}
