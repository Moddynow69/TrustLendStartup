import type { Role } from "@/types";

/*
 * Roles (requirements: "Entities"):
 *  - ADMIN: adds admins, ops and partners; manages leads and payouts
 *  - OPERATIONS: manages leads only (verification and stages), no payouts
 *  - PARTNER: adds leads and confirmations, manages their confirmations
 *
 * The former DSA role was merged into PARTNER. Older accounts may still
 * have "DSA" (or a lower-case variant) stored, so every role read from the
 * database goes through normalizeRole.
 */

export const ROLES: Role[] = ["PARTNER", "OPERATIONS", "ADMIN"];

export const ROLE_LABELS: Record<Role, string> = {
  PARTNER: "Partner",
  OPERATIONS: "Operations",
  ADMIN: "Admin",
};

/** Maps a stored role to a current one, or null if it isn't recognised. */
export function normalizeRole(stored: unknown): Role | null {
  if (typeof stored !== "string") return null;
  const upper = stored.trim().toUpperCase();
  if (upper === "DSA") return "PARTNER";
  return (ROLES as string[]).includes(upper) ? (upper as Role) : null;
}
