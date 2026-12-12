import "server-only";
import { adminDb, COLLECTIONS, FieldValue } from "@/lib/firebase/admin";
import { BadRequestError, NotFoundError } from "@/lib/api-response";
import { timelineSections } from "@/lib/business/status-flow";
import type { CaseType, LeadRemark, UserProfile } from "@/types";

/*
 * Admin-only remarks on the sections of a lead's timeline (requirements:
 * "Add remarks feature to every section in Timeline of Lead. Access only
 * to the Admin"). They live in their own subcollection, leads/{id}/remarks,
 * and are only ever read through the Admin-only remarks route, so they
 * never reach other roles with the lead or its timeline.
 */

const remarks = (leadId: string) =>
  adminDb.collection(COLLECTIONS.leads).doc(leadId).collection("remarks");

function serializeRemark(id: string, data: FirebaseFirestore.DocumentData): LeadRemark {
  return {
    id,
    section: data.section,
    text: data.text,
    createdBy: data.createdBy,
    createdByName: data.createdByName ?? "",
    createdAt: data.createdAt?.toDate?.().toISOString?.() ?? data.createdAt,
  };
}

export async function listRemarks(leadId: string): Promise<LeadRemark[]> {
  const snap = await remarks(leadId).orderBy("createdAt", "asc").get();
  return snap.docs.map((d) => serializeRemark(d.id, d.data()));
}

export async function addRemark(
  leadId: string,
  input: { section: string; text: string },
  admin: Pick<UserProfile, "id" | "name">
): Promise<LeadRemark> {
  const leadSnap = await adminDb.collection(COLLECTIONS.leads).doc(leadId).get();
  if (!leadSnap.exists) throw new NotFoundError("Lead not found");
  const caseType = leadSnap.get("caseType") as CaseType;
  if (!timelineSections(caseType).includes(input.section)) {
    throw new BadRequestError("That isn't a section of this lead's timeline.");
  }

  const ref = await remarks(leadId).add({
    section: input.section,
    text: input.text,
    createdBy: admin.id,
    createdByName: admin.name,
    createdAt: FieldValue.serverTimestamp(),
  });
  const snap = await ref.get();
  return serializeRemark(snap.id, snap.data()!);
}
