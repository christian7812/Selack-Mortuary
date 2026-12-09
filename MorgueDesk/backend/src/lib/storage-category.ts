export type StorageCategory = "VIP" | "Standard";

export function isStorageCategory(value: unknown): value is StorageCategory {
  return value === "VIP" || value === "Standard";
}
