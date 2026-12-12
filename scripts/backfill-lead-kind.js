/**
 * One-time backfill: sets `kind: "LEAD"` on leads created before lead kinds
 * existed. The app already reads a missing kind as LEAD, but the lead
 * list's "Lead / Confirmation" filter is a Firestore query, which can't
 * match a field that isn't there.
 *
 * Only adds the field to leads that have none; never changes an existing
 * kind. Dry run by default; pass --apply to write:
 *   npm run backfill:lead-kind
 *   npm run backfill:lead-kind -- --apply
 */
const path = require("path");
const admin = require("firebase-admin");
require("dotenv").config({ path: path.resolve(__dirname, "..", ".env.local") });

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
  const leads = await db.collection("leads").get();
  const missing = leads.docs.filter((d) => d.get("kind") !== "LEAD" && d.get("kind") !== "CONFIRMATION");

  console.log(`${leads.size} lead(s); ${missing.length} without a kind:`);
  for (const d of missing) console.log(`  ${d.id}  ${d.get("customerName")}  (kind: ${JSON.stringify(d.get("kind"))}) -> LEAD`);
  if (!missing.length) return console.log("Nothing to backfill.");
  if (!apply) return console.log(`\nDry run: ${missing.length} lead(s) would get kind "LEAD". Re-run with --apply to write.`);

  // Batches of up to 500 writes.
  for (let i = 0; i < missing.length; i += 500) {
    const batch = db.batch();
    for (const d of missing.slice(i, i + 500)) batch.update(d.ref, { kind: "LEAD" });
    await batch.commit();
  }
  console.log(`\nUpdated ${missing.length} lead(s).`);
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err.message);
    process.exit(1);
  });
