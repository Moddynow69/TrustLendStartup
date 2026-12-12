import type { Lead, Payout, Role, UserProfile } from "@/types";

/** The parts of a user that access rules look at. */
export type Actor = Pick<UserProfile, "id" | "role">;

/** Partners add leads and confirmations. */
export const canCreateLead = (role: Role) => role === "PARTNER";

export const canViewAllLeads = (role: Role) => role === "ADMIN" || role === "OPERATIONS";

/** Partners see leads they created or are currently assigned to. */
export const canViewLead = (user: Actor, lead: Pick<Lead, "createdBy" | "assignedTo">) =>
  canViewAllLeads(user.role) || lead.createdBy === user.id || lead.assignedTo === user.id;

/** Only Admin can reassign a lead (it moves who gets the payout). */
export const canReassignLead = (role: Role) => role === "ADMIN";

/** Operations manage leads only, so they have no access to payouts at all. */
export const canAccessPayouts = (role: Role) => role === "ADMIN" || role === "PARTNER";

/** Admin sees every payout; a partner sees payouts paid to them. */
export const canViewAllPayouts = (role: Role) => role === "ADMIN";

export const canViewPayout = (user: Actor, payout: Pick<Payout, "payeeId">) =>
  canViewAllPayouts(user.role) || (user.role === "PARTNER" && payout.payeeId === user.id);

export const canSetVerificationStatus = (role: Role) =>
  role === "OPERATIONS" || role === "ADMIN";

/**
 * Moving a lead through its stages: Admin and Operations on any lead; a
 * partner only on their own confirmation cases (requirements: "In 'add
 * confirmation' process, DSA will also have access to move the case forward").
 */
export function canUpdateCaseStatus(
  user: Actor,
  lead: Pick<Lead, "kind" | "createdBy" | "assignedTo">
): boolean {
  if (user.role === "ADMIN" || user.role === "OPERATIONS") return true;
  return (
    user.role === "PARTNER" &&
    lead.kind === "CONFIRMATION" &&
    (lead.createdBy === user.id || lead.assignedTo === user.id)
  );
}

export const canManageUsers = (role: Role) => role === "ADMIN";
