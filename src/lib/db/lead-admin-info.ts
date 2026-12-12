import "server-only";
import { adminDb, COLLECTIONS, FieldValue } from "@/lib/firebase/admin";
import { NotFoundError } from "@/lib/api-response";
import type { LeadAdminInfo } from "@/types";

/*
 * Admin-only information about a lead (requirements: "a field for Code
 * used in Lead, only visible to Admin, for information purposes"). Kept in
 * its own document, leads/{id}/adminOnly/info, and only served by the
 * Admin-only admin-info route, so it never reaches other roles with the
 * lead itself.
 */

const infoRef = (leadId: string) =>
  adminDb.collection(COLLECTIONS.leads).doc(leadId).collection("adminOnly").doc("info");

export async function getLeadAdminInfo(leadId: string): Promise<LeadAdminInfo> {
  const snap = await infoRef(leadId).get();
  const data = snap.data() ?? {};
  return {
    codeUsed: data.codeUsed ?? null,
    updatedAt: data.updatedAt?.toDate?.().toISOString?.() ?? null,
  };
}

export async function setLeadAdminInfo(
  leadId: string,
  input: { codeUsed: string | null },
  updatedBy: string
): Promise<LeadAdminInfo> {
  const lead = await adminDb.collection(COLLECTIONS.leads).doc(leadId).get();
  if (!lead.exists) throw new NotFoundError("Lead not found");
  await infoRef(leadId).set(
    { codeUsed: input.codeUsed, updatedBy, updatedAt: FieldValue.serverTimestamp() },
    { merge: true }
  );
  return getLeadAdminInfo(leadId);
}
