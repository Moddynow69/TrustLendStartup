import "server-only";
import { adminDb, COLLECTIONS } from "@/lib/firebase/admin";
import type { DashboardStats, UserProfile } from "@/types";
import { timeframeStart, type Timeframe } from "@/lib/business/timeframes";
import { canAccessPayouts, canViewAllLeads, canViewAllPayouts } from "@/lib/business/permissions";
import { mineFilter } from "@/lib/db/leads";

/**
 * Exact dashboard counts via Firestore count() aggregations, which are
 * computed server-side from the indexes (billed at about one read per
 * 1,000 matching entries) instead of loading documents. Scoped like the
 * list endpoints: partners count leads they created or are assigned to,
 * and payouts paid to them.
 *
 * Two groups:
 *  - "In the timeframe": leads created since the timeframe's start (all of
 *    them for Lifetime), by outcome and verification colour.
 *  - "Needs attention now": work queues (payouts awaiting payment, leads
 *    awaiting verification, open "new copy" requests), always counted in
 *    full, whatever the timeframe.
 */
export async function getDashboardStats(user: UserProfile, timeframe: Timeframe = "LIFETIME"): Promise<DashboardStats> {
  const since = timeframeStart(timeframe);
  const allLeads = (): FirebaseFirestore.Query => {
    const q = adminDb.collection(COLLECTIONS.leads);
    return canViewAllLeads(user.role) ? q : q.where(mineFilter(user.id));
  };
  // Ordered newest first so the timeframe counts use the same (field, createdAt desc)
  // indexes as the lead list; the order doesn't change a count.
  const leads = (): FirebaseFirestore.Query =>
    since ? allLeads().where("createdAt", ">=", since).orderBy("createdAt", "desc") : allLeads();
  const payouts = (): FirebaseFirestore.Query => {
    const q = adminDb.collection(COLLECTIONS.payouts);
    return canViewAllPayouts(user.role) ? q : q.where("payeeId", "==", user.id);
  };
  const count = async (q: FirebaseFirestore.Query) => (await q.count().get()).data().count;

  const [totalLeads, red, yellow, green, disbursed, rejected, awaitingPayment, leadsNeedingNewCopy, awaitingVerification] =
    await Promise.all([
      count(leads()),
      count(leads().where("verificationStatus", "==", "RED")),
      count(leads().where("verificationStatus", "==", "YELLOW")),
      count(leads().where("verificationStatus", "==", "GREEN")),
      count(leads().where("status", "==", "DISBURSED")),
      count(leads().where("status", "==", "REJECTED")),
      canAccessPayouts(user.role) ? count(payouts().where("status", "==", "APPROVED")) : Promise.resolve(null),
      // Maintained by the documents module as requests open and close.
      count(allLeads().where("openDocumentRequests", ">", 0)),
      // Operations' first job is verification, so they see that queue instead of payouts.
      user.role === "OPERATIONS" ? count(allLeads().where("verificationStatus", "==", null)) : Promise.resolve(null),
    ]);

  return {
    timeframe,
    since: since?.toISOString() ?? null,
    totalLeads,
    red,
    yellow,
    green,
    disbursed,
    rejected,
    awaitingPayment,
    awaitingVerification,
    leadsNeedingNewCopy,
  };
}
