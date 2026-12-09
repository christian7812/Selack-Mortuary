export type Role = "Administrator" | "Staff";
export function isRole(value: unknown): value is Role {
  return value === "Administrator" || value === "Staff";
}
export function canAuthenticate(active: unknown, role: unknown): role is Role {
  return active === true && isRole(role);
}
export function can(role: Role, action: string): boolean {
  if (role === "Administrator") return true;
  return ["deceased:read", "deceased:write", "storage:read", "release:complete", "documents:write"].includes(action);
}
