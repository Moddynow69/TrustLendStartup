/**
 * One-time migration to the new stage flows.
 *
 *   Secured:   Bank Submission → Credit → Soft Sanctioned → Technical →
 *              Legal → Final Sanction → Disbursed
 *   Unsecured: Bank Submission → Credit → FI → Underwriting →
 *              Final Sanction → Disbursed
 *
 * Stages that no longer exist are mapped (same table as LEGACY_STATUS_MAP
 * in src/lib/business/status-flow.ts):
 *   JVR, LOGIN -> BANK_SUBMITTED      SANCTION -> FINAL_SANCTION
 * Every other stage keeps its name. The old stage is kept on the lead as
 * `legacyStatus`, a "STAGE_MIGRATED" timeline entry records the change, and
 * old timeline entries are left as they are (the app shows them under the
 * stage they map to).
 *
 * Dry run by default; pass --apply to write:
 *   npm run migrate:stages
 *   npm run migrate:stages -- --apply
 */
const path = require("path");
const admin = require("firebase-admin");
require("dotenv").config({ path: path.resolve(__dirname, "..", ".env.local") });

const LEGACY_STATUS_MAP = { JVR: "BANK_SUBMITTED", LOGIN: "BANK_SUBMITTED", SANCTION: "FINAL_SANCTION" };
const LABELS = {
  LEAD_SUBMITTED: "Lead Submitted",
  BANK_SUBMITTED: "Bank Submission",
  CREDIT: "Credit",
  SOFT_SANCTION: "Soft Sanctioned",
  TECHNICAL: "Technical",
  LEGAL: "Legal",
  FI: "FI",
  UNDERWRITING: "Underwriting",
  FINAL_SANCTION: "Final Sanction",
  DISBURSED: "Disbursed",
  REJECTED: "Rejected",
  JVR: "JVR",
  LOGIN: "Log In",
  SANCTION: "Sanction",
};

/** What the person working the lead should know after the move. */
function noteFor(caseType, from, to) {
  if (caseType === "SECURED" && from === "TECHNICAL") {
    return "Credit and Soft Sanctioned now come before Technical; this lead will go Technical → Legal → Final Sanction without them.";
  }
  if (caseType === "SECURED" && from === "CREDIT") {
    return "Technical now comes after Credit, so it will come up again (Credit → Soft Sanctioned → Technical).";
  }
  if (caseType === "UNSECURED" && from === "CREDIT") {
    return "FI now comes after Credit, so the field visits will be needed (Credit → FI → Underwriting).";
  }
  if (to === "FINAL_SANCTION") return "The sanctioned amount will be asked for when it's disbursed.";
  if (caseType === "UNSECURED" && to === "FI") return "Both field visits need recording before Underwriting.";
  return "";
}

function privateKey() {
  let k = (process.env.FIREBASE_ADMIN_PRIVATE_KEY || "").trim();
  if (k.startsWith('"') && k.endsWith('"')) k = k.slice(1, -1);
  k = k.replace(/\r/g, "");
  if (!k.includes("\n")) k = k.split(String.fromCharCode(92) + "n").join("\n");
  return k;
}

admin.initializeApp({
  credential: admin.credential.cert({
    projectId: process.env.FIREBASE_ADMIN_PROJECT_ID,
    clientEmail: process.env.FIREBASE_ADMIN_CLIENT_EMAIL,
    privateKey: privateKey(),
  }),
});

async function main() {
  const apply = process.argv.includes("--apply");
  const db = admin.firestore();
  const leads = await db.collection("leads").orderBy("createdAt", "asc").get();

  const changes = [];
  console.log(`${leads.size} lead(s):\n`);
  for (const doc of leads.docs) {
    const { customerName, caseType, status } = doc.data();
    const to = LEGACY_STATUS_MAP[status] ?? status;
    const note = noteFor(caseType, status, to);
    const move = to === status ? `${LABELS[status] ?? status} (unchanged)` : `${LABELS[status]} -> ${LABELS[to]}`;
    console.log(`  ${doc.id}  ${customerName}  [${caseType}]  ${move}${note ? `\n      note: ${note}` : ""}`);
    if (to !== status) changes.push({ ref: doc.ref, from: status, to });
  }

  if (!changes.length) return console.log("\nNothing to migrate.");
  if (!apply) return console.log(`\nDry run: ${changes.length} lead(s) would change stage. Re-run with --apply to write.`);

  const batch = db.batch();
  const now = admin.firestore.FieldValue.serverTimestamp();
  for (const c of changes) {
    batch.update(c.ref, { status: c.to, legacyStatus: c.from, updatedAt: now });
    batch.set(c.ref.collection("logs").doc(), {
      status: "STAGE_MIGRATED",
      note: `New stage flow: ${LABELS[c.from]} is now ${LABELS[c.to]}`,
      updatedBy: "system",
      timestamp: now,
      occurredAt: now,
    });
  }
  await batch.commit();
  console.log(`\nUpdated ${changes.length} lead(s).`);
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err.message);
    process.exit(1);
  });
