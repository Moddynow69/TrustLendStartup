/**
 * One-time migration: the DSA role was merged into PARTNER.
 *
 * Rewrites every user whose stored role isn't one of the current upper-case
 * roles (e.g. "DSA", "dsa", "partner") to the role the app already reads it
 * as (see normalizeRole in src/lib/business/roles.ts). Users with a role the
 * app doesn't recognise are listed and left alone.
 *
 * Dry run by default; pass --apply to write:
 *   npm run migrate:roles
 *   npm run migrate:roles -- --apply
 */
const path = require("path");
const admin = require("firebase-admin");
require("dotenv").config({ path: path.resolve(__dirname, "..", ".env.local") });

const CURRENT = ["PARTNER", "OPERATIONS", "ADMIN"];

function normalizeRole(stored) {
  if (typeof stored !== "string") return null;
  const upper = stored.trim().toUpperCase();
  if (upper === "DSA") return "PARTNER";
  return CURRENT.includes(upper) ? upper : null;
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
  const users = await db.collection("users").get();

  const changes = [];
  for (const doc of users.docs) {
    const stored = doc.get("role");
    if (CURRENT.includes(stored)) continue;
    const next = normalizeRole(stored);
    if (!next) {
      console.warn(`  ! ${doc.id}: role ${JSON.stringify(stored)} isn't recognised; left alone`);
      continue;
    }
    changes.push({ ref: doc.ref, id: doc.id, name: doc.get("name"), from: stored, to: next });
  }

  for (const c of changes) console.log(`  ${c.id} (${c.name}): ${c.from} -> ${c.to}`);
  if (!changes.length) return console.log("Nothing to migrate.");
  if (!apply) return console.log(`\nDry run: ${changes.length} user(s) would change. Re-run with --apply to write.`);

  const batch = db.batch();
  for (const c of changes) {
    batch.update(c.ref, {
      role: c.to,
      roleMigratedFrom: c.from,
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    });
  }
  await batch.commit();
  console.log(`\nUpdated ${changes.length} user(s).`);
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err.message);
    process.exit(1);
  });
