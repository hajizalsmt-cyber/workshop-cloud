import type { Role } from "./types";

export const ROLE_HOME: Record<Role, string> = {
  sales: "/sales",
  technician: "/technician",
  supervisor: "/supervisor",
  admin: "/admin",
};

export function roleHome(role: Role): string {
  return ROLE_HOME[role] ?? "/login";
}
