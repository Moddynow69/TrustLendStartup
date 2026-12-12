# Loan Bandhu

CRM and payout tracking platform for loan partners, operations, and admins.

## Stack

- **Frontend:** Next.js 14 (App Router), TypeScript, Tailwind CSS, TanStack Query
- **Backend:** Next.js Route Handlers (App Router), Firebase Auth + Firestore via the Admin SDK
- **Deploy:** Vercel (app) + Firebase (Auth/Firestore)

## Project structure

```
src/
  app/
    (auth)/login/            Public login page
    (dashboard)/             Auth-guarded shell (sidebar + pages)
      dashboard/             Role-aware summary dashboard
      leads/                 Lead list + detail + timeline
      payouts/               Payout list + detail
      admin/                 Admin lead overview
      admin/users/           Admin user management
    api/
      auth/                  login, logout, me
      leads/                 CRUD, verification-status, status, timeline
      payouts/               list/get, process, status, timeline
      admin/                 leads, users
    providers.tsx            React Query + Auth context
    layout.tsx / globals.css
  components/                UI primitives, leads, payouts, admin, layout
  hooks/                     useAuth, useLeads, usePayouts, useUsers
  lib/
    firebase/                client.ts (browser SDK), admin.ts (Admin SDK, server-only)
    auth/                    session cookie issuance/verification, rate limiting
    business/                status-flow.ts (Secured/Unsecured stage machine), permissions.ts
    db/                      Firestore repository functions for leads/payouts
    validations/             Zod schemas for every mutating endpoint
  types/                     Shared domain types
  middleware.ts              Edge-level route guard (cookie presence check)
firestore.rules              Locks out all direct client access (Admin SDK bypasses this)
firestore.indexes.json       Composite indexes required by the filter queries
```

## Local setup

1. `npm install`
2. Create a Firebase project → enable **Authentication → Email/Password** and **Firestore**.
3. Copy `.env.example` to `.env.local` and fill in:
   - The web app config (`NEXT_PUBLIC_FIREBASE_*`) from Project Settings → General.
   - A service account key (`FIREBASE_ADMIN_*`) from Project Settings → Service Accounts → Generate new private key.
4. Deploy Firestore rules/indexes: `firebase deploy --only firestore`
5. Bootstrap your first Admin account directly via the Firebase Console (Authentication tab → Add user), then manually add the matching Firestore doc at `users/{uid}` with `role: "ADMIN"`, `isActive: true`. Every other account is provisioned from the app afterward via `/admin/users`.

   Alternatively, run `npm run seed:users` to create a starter Admin (`admin` / `ADMINLOCK`) and Partner (`dsa` / `JustDoIt`) account in one shot — see `scripts/seed-users.js`. It reads `.env.local` directly and is safe to re-run (it updates the account if it already exists instead of failing).

   > **Note:** those two seed passwords don't satisfy the app's own password policy (letter + number, enforced only when an admin creates an account or resets a password in the app), because the seed script talks to Firebase Auth directly and Firebase itself only requires 6+ characters. They'll work fine for logging in, but if you later reset either password *through the app's admin UI*, you'll need one that includes a number.

6. `npm run dev`

> **Upgrading an existing database:** payouts now carry a denormalized `createdBy` (the lead creator) so partner payout lists can query it directly. Deploy the updated indexes (`firebase deploy --only firestore:indexes`), then run `npm run backfill:payouts` once so older payouts get the field. It's safe to re-run.

### Troubleshooting: "Failed to parse private key... Invalid PEM formatted message"

This means `FIREBASE_ADMIN_PRIVATE_KEY` isn't reaching the SDK as valid PEM text — it's an env-var formatting issue, not a code bug. Fixes, in order of likelihood:

- **Wrap the value in double quotes** in `.env.local` and paste the `private_key` field from the service account JSON exactly as-is (see the comment in `.env.example`).
- **Don't manually convert `\n` to real line breaks** — the code expects the literal two-character sequence `\n` and converts it itself. If your editor or a Windows tool "helpfully" expanded them into real newlines, only the first line survives when the env file is parsed.
- **Restart the dev server** after editing `.env.local` — Next.js doesn't hot-reload env vars.
- If you're on Vercel, paste the key into its dashboard's env var UI (which handles multi-line values natively) rather than a single-line input, or base64-encode the whole key and paste that — `lib/firebase/admin.ts` auto-detects and decodes a base64-encoded key too.

## How authentication works

Firebase Auth's Admin SDK can create/manage users but cannot verify a password directly, so login is a 3-step exchange, all orchestrated by `useAuth().login()`:

1. Client posts the typed identifier (email or username) to `POST /api/auth/login` → server resolves it to the real Firebase Auth email (looking up Firestore for username accounts).
2. Client calls `signInWithEmailAndPassword` against the **Firebase JS SDK** directly — this is the step that actually checks the password — and gets an ID token.
3. Client posts that ID token back to `POST /api/auth/login` → server verifies it via the Admin SDK and mints a secure, http-only session cookie.

Every subsequent API request is authenticated by verifying that session cookie server-side (`requireUser` / `requireRole` in `lib/auth/session.ts`), never by trusting anything the client sends about who it is.

## Business rules enforced server-side

- **Loan products** come from one catalog (`lib/business/loan-products.ts`): HL and LAP (always secured, split into residential/commercial), PL and BL (always unsecured), and "Other" (described in free text, with secured/unsecured chosen). The server rejects combinations that aren't in the catalog, sets the case type from the loan type, and generates the list label (`productType`), e.g. "HL · Residential · P+C". Leads created before this keep their free-text product and have no `loan`.

- A lead cannot enter the Secured/Unsecured stage flow until `verificationStatus` is `GREEN` (`lib/business/status-flow.ts` + the `/status` route).
- Stage transitions are validated against a strict ordered array per `caseType` — skipping or reversing a stage is rejected with a 400. `REJECTED` is reachable from any non-terminal stage and always requires `rejectionReason`.
- **Stage flows** (`lib/business/status-flow.ts`, unit-tested):
  - Secured: Bank Submission → Credit → Soft Sanctioned → Technical → Legal → Final Sanction → Disbursed
  - Unsecured: Bank Submission → Credit → FI → Underwriting → Final Sanction → Disbursed. FI has two field visits (residential, office), recorded with `POST /api/leads/[id]/fi-visits`; both are needed before Underwriting.
  - Moving to Final Sanction requires the **sanctioned amount** (`lead.sanctionedAmount`).
  - Every stage move and FI visit can carry `occurredAt`, the date it actually happened (defaults to now; can't be in the future or before the current stage began). The timeline shows it, plus when it was recorded if later.
  - Old stages are mapped: JVR / Log In → Bank Submission, Sanction → Final Sanction (`LEGACY_STATUS_MAP`). `npm run migrate:stages` moves existing leads (dry run by default, `-- --apply` to write); until then the app reads them as their new stage.
- **Timeline remarks** are Admin-only: `GET/POST /api/leads/[id]/remarks`, stored in `leads/{id}/remarks` and never included in lead or timeline responses.
- A payout is only ever created when a lead's status becomes `DISBURSED`, in the same Firestore transaction as the status change, and is paid to the lead's assignee at that moment. It is calculated on the **sanctioned amount** (leads disbursed before the sanctioned amount existed used the loan amount); `computePayout` in `lib/business/payout-plans.ts`, unit-tested:
  - **Secured leads** (`scheme: "PLAN"`): the lender's commission (% of the sanctioned amount) is entered at disbursal and the lead's plan splits it. `commissionAmount = sanctionedAmount × commissionRate`, `payoutRate = 1 − adminShare`, `payoutAmount = commissionAmount × payoutRate`.
  - **Unsecured leads** (`scheme: "UNSECURED_FLAT"`): a flat 0.25% of the sanctioned amount, with no plan and no commission to enter.
- **Leads and confirmations** (`lib/business/lead-kinds.ts`, unit-tested). Partners get "Add lead" and "Add confirmation" on the dashboard and leads page:
  - **Lead** (`kind: "LEAD"`): worked by the LB team. Secured leads choose 50-50 or 70-30; unsecured leads pay the flat rate. The bank / NBFC / ARC is optional: Admin or Operations set it later (`PATCH /api/leads/[id]/bank`), and it must be set before the lead is marked Green (Green moves it to Bank Submission).
  - **Confirmation** (`kind: "CONFIRMATION"`): a Personalized case the partner manages fully, including moving its stages. Secured loans only, always the partner's Personalized rate (an admin must have set one), and the bank / NBFC / ARC is mandatory.
- **Dashboard timeframe** (`lib/business/timeframes.ts`, unit-tested): This month / This quarter / Last 6 months / This financial year (from 1 Apr) / Lifetime, with boundaries at midnight IST. The lead cards count leads *created* in the timeframe; the "Needs attention now" queues (payouts awaiting payment, awaiting verification, new-copy requests) always count everything open. `GET /api/dashboard?timeframe=`.
- **Lead filters**: search, case type, verification, status, plus loan type, payout plan, lead/confirmation, bank, created-in timeframe and (Admin) assigned partner. Each filter field has a `(field, createdAt desc)` and `(field, customerName)` index, which Firestore merges for combinations. A name search together with a "created" filter checks the date in the server rather than in the query. Leads created before structured loan types don't match a loan-type filter. `npm run backfill:lead-kind` (dry run by default) adds `kind: "LEAD"` to older leads so the lead/confirmation filter matches them.
- **Code used** is Admin-only lead information: `GET/PUT /api/leads/[id]/admin-info`, stored in `leads/{id}/adminOnly/info`, never included in lead responses.
- **Payout plans** (secured leads only), named partner share first: `50-50` (full work by the LB team), `70-30` (partner handles the customer, LB the bank; partner gets 70%), and `PERSONALIZED` (fully managed by the partner or customer; used by confirmations). `90-10` is retired: it can't be chosen, but leads created on it keep it (partner 10%). Plan rates are stored as the LB (admin) share; `PERSONALIZED` resolves at disbursal from the assignee's `personalizedPayoutRate` (also an LB share; the admin screen asks for the partner's share and converts). A lead's plan is fixed once submitted; terms pages at `/terms/<plan>`.
- **Payout statuses** (`lib/business/payout-status.ts`): new payouts start **Approved**; Approved → Paid (final) or → Dump/On hold (`HOLD`); Dump/On hold → Approved. Pending was removed (any stored `PENDING` is read as Approved). `GET /api/payouts/summary` gives the role-scoped counts and ₹ totals shown on the Payouts page ("Total payout received" = paid), via count/sum aggregations that need the `payoutAmount` composite indexes in `firestore.indexes.json`.
- **Roles** (`lib/business/roles.ts`, `lib/business/permissions.ts`, unit-tested):
  - **Admin:** adds admins, operations and partners; manages leads and payouts.
  - **Operations:** manages leads only: verification and stage updates on every lead. No access to payouts.
  - **Partner:** adds leads, sees leads they created or are assigned to, and the payouts paid to them. A partner can also move the stages of their own **confirmation** cases (`lead.kind === "CONFIRMATION"`).
  - The old **DSA** role was merged into Partner. Accounts still stored as `DSA` are read as Partner everywhere (`normalizeRole`); `npm run migrate:roles` rewrites them in Firestore (dry run by default, `-- --apply` to write).
- **Lead ownership:** a new lead is assigned to its creator. Only an ADMIN can reassign it (`PATCH /api/leads/[id]/assignee`), and only to an active partner while the lead is still open; on the `PERSONALIZED` plan the new assignee must have a personalized rate. Partners see leads they created **or** are assigned to. When a lead is disbursed, its **current assignee** is paid (`payeeId` on the payout) and sees the payout; the creator, if different, does not.
- **Payout visibility:** partners see payouts paid to them; only ADMIN sees all payouts and changes their status. Operations have no access to payouts.

## Lead documents and comments

Customer documents (PAN, address proof, bank statements, income proof, property papers, other) attach to each lead and live in a **private Supabase Storage bucket** (free plan). Only the server talks to Supabase, using the secret key; browsers only ever receive short-lived signed links, issued after the server checks lead access.

- **Upload:** `POST /api/leads/{id}/documents` checks access, type (PDF/JPG/PNG) and size (10 MB) and returns a one-time upload link; the browser uploads straight to Supabase, so files never pass through the server. The bucket itself also enforces the size limit and file types. `POST …/{docId}/complete` then checks the stored file's size, type and first bytes before saving it. Large phone photos are shrunk in the browser first (longer side 2000 px, JPEG) so the free storage lasts longer.
- **View:** `GET …/{docId}/url` re-checks access, logs the view and returns a 5-minute read link.
- **Who:** anyone who can see the lead (creator or assignee partner, Operations, Admin) can view, upload and comment while it's open. Partners can delete their own uploads until the lead is Green; Admins can delete any; disbursed/rejected leads are read-only. Rules: `lib/business/documents.ts` (unit-tested).
- **Comments:** each document has a thread (`…/{docId}/comments`). Operations/Admin can tick "Ask for a new copy"; a replacement upload (or "Mark resolved") clears it. Open requests are counted on the lead (`openDocumentRequests`) for the dashboard.
- **Deleting:** soft by default (the file stays for the audit trail). Admins can delete permanently (`?permanent=true`) for erasure requests: every version and the comment text are removed.
- **Data layout:** file records in Firestore at `leads/{id}/documents/{docId}` (docId = category for checklist slots), with `comments` beneath and `leads/{id}/documentActivity` for uploads, views and deletions. Files in Supabase at `leads/{leadId}/{docId}/{timestamp}-{name}`. All Supabase-specific code is in `lib/storage/documents-storage.ts`.

### Setting up document storage (one-time, free)

1. Create a free project at [supabase.com](https://supabase.com) (no card needed), region **South Asia (Mumbai)**.
2. Supabase → Project Settings → API: copy the project URL and the **secret key** (`service_role` on older projects) into `.env.local` and your hosting provider as `SUPABASE_URL` and `SUPABASE_SECRET_KEY`. Never put the secret key in browser code or Git.
3. Create the private bucket with its limits: `npm run setup:documents-storage`
4. No CORS setup is needed; Supabase accepts uploads from any site with a valid signed link.

**Free plan limits:** about 1 GB of files and 5 GB of downloads a month (check supabase.com/pricing). When storage is full, uploads are refused with a clear message. Free projects **pause after a week with no activity**; restore them from the Supabase dashboard.

## Known MVP simplifications (documented, not hidden)

- Lead documents: abandoned uploads (started but never completed) and documents past their retention period are not yet cleaned up automatically; there's no malware scanning and no notifications for new-copy requests yet. Supabase's signed upload links stay valid for 2 hours (not configurable); the server still verifies every file before accepting it.

- The login rate limiter (`lib/auth/rate-limit.ts`) is in-memory, which is fine for a single Vercel instance but won't share state across concurrently-scaled serverless functions — swap in Upstash/Redis before you need real brute-force protection at scale.
- `search` on the leads list does a Firestore prefix match on `customerName`; there's no full-text search. Pair with Algolia/Typesense if you need fuzzy search.
- There is no self-service password reset: users who forget their password ask an admin, who sets a new one in `/admin/users` → Manage user. (Username-only accounts have no real inbox, so email-based reset can't cover them anyway.)
