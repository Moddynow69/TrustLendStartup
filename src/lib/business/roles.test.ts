import { describe, expect, it } from "vitest";
import { normalizeRole } from "./roles";
import {
  canAccessPayouts,
  canCreateLead,
  canManageUsers,
  canReassignLead,
  canSetVerificationStatus,
  canUpdateCaseStatus,
  canViewAllPayouts,
  canViewLead,
  canViewPayout,
} from "./permissions";
import type { LeadKind } from "@/types";

describe("normalizeRole", () => {
  it("maps the retired DSA role, in any case, to PARTNER", () => {
    expect(normalizeRole("DSA")).toBe("PARTNER");
    expect(normalizeRole("dsa")).toBe("PARTNER");
    expect(normalizeRole(" Dsa ")).toBe("PARTNER");
  });
  it("keeps current roles and fixes their case", () => {
    expect(normalizeRole("PARTNER")).toBe("PARTNER");
    expect(normalizeRole("operations")).toBe("OPERATIONS");
    expect(normalizeRole("ADMIN")).toBe("ADMIN");
  });
  it("refuses anything else", () => {
    for (const bad of ["", "SUPERADMIN", null, undefined, 3, {}]) {
      expect(normalizeRole(bad)).toBeNull();
    }
  });
});

const admin = { id: "a", role: "ADMIN" as const };
const ops = { id: "o", role: "OPERATIONS" as const };
const partner = { id: "p", role: "PARTNER" as const };
const lead = (kind: LeadKind, createdBy = "p", assignedTo = "p") => ({ kind, createdBy, assignedTo });

describe("entity permissions", () => {
  it("Admin: users, leads and payouts", () => {
    expect(canManageUsers("ADMIN")).toBe(true);
    expect(canReassignLead("ADMIN")).toBe(true);
    expect(canAccessPayouts("ADMIN")).toBe(true);
    expect(canViewAllPayouts("ADMIN")).toBe(true);
    expect(canCreateLead("ADMIN")).toBe(false);
  });

  it("Operations: manage leads only, no payouts", () => {
    expect(canSetVerificationStatus("OPERATIONS")).toBe(true);
    expect(canUpdateCaseStatus(ops, lead("LEAD", "x", "x"))).toBe(true);
    expect(canViewLead(ops, lead("LEAD", "x", "x"))).toBe(true);
    expect(canAccessPayouts("OPERATIONS")).toBe(false);
    expect(canViewPayout(ops, { payeeId: "o" })).toBe(false);
    expect(canManageUsers("OPERATIONS")).toBe(false);
    expect(canReassignLead("OPERATIONS")).toBe(false);
    expect(canCreateLead("OPERATIONS")).toBe(false);
  });

  it("Partner: adds leads, sees own leads and payouts, can't verify", () => {
    expect(canCreateLead("PARTNER")).toBe(true);
    expect(canViewLead(partner, lead("LEAD"))).toBe(true);
    expect(canViewLead(partner, lead("LEAD", "x", "x"))).toBe(false);
    expect(canViewPayout(partner, { payeeId: "p" })).toBe(true);
    expect(canViewPayout(partner, { payeeId: "x" })).toBe(false);
    expect(canSetVerificationStatus("PARTNER")).toBe(false);
    expect(canManageUsers("PARTNER")).toBe(false);
  });

  it("Partner moves stages only on their own confirmation cases", () => {
    expect(canUpdateCaseStatus(partner, lead("CONFIRMATION"))).toBe(true);
    expect(canUpdateCaseStatus(partner, lead("CONFIRMATION", "x", "p"))).toBe(true);
    expect(canUpdateCaseStatus(partner, lead("CONFIRMATION", "x", "x"))).toBe(false);
    expect(canUpdateCaseStatus(partner, lead("LEAD"))).toBe(false);
    expect(canUpdateCaseStatus(admin, lead("LEAD", "x", "x"))).toBe(true);
  });
});
