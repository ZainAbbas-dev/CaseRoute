# CaseRoute Stage 1

The existing Next.js, Express, Prisma, PostgreSQL, and Socket.IO application is the basis for the rebuild. Stage 1 adds an English public landing page, the existing teal design across the authentication flow, desktop workspace navigation, and shared account settings for clients, lawyers, and administrators.

## Implemented

- Client and lawyer registration, password hashing, database-backed 24-hour bearer sessions with hashed tokens, server-side logout, and session revocation on password reset.
- Explicit, single-use email verification with a one-hour validity period. Existing accounts retain their records and can sign in to request verification before using case data.
- Session and role checks on workspace routes. Backend authorization protects case and document access, case resolution, marketplace access, chat, lawyer profiles, and admin actions.
- An initial migration, a compatibility migration, and additive migrations for authentication and future workflow data. The new data structures cover verification reviews, case requests, conflicts, case history, conversations, calls, and audit logs. Existing document and message records remain linked to their cases.

## Operational requirements

Set the backend and frontend variables listed in their respective `.env.example` files. Email checks use a controlled local recipient and provider stub. Production requires a verified Resend sender. Apply the migrations and regenerate Prisma Client before deploying both services.

## Stage 1 snapshot before Stage 2

Stage 1 shipped with placeholder categorization and a direct-assignment flow. Stage 2 replaces both. The original Stage 1 release did not have private object storage, WebRTC calling, or full workflow auditing. Legacy document payloads stay in PostgreSQL with member authorization. Session bearer tokens are stored in browser storage for the existing split frontend/API deployment. Deployment-level rate limiting and a same-origin cookie session rollout remain open hardening work.

## Verification results

- Applied the SQL migrations to a fresh local PostgreSQL database and the additive migrations to the existing development fixture. An existing account retained its password and entered the verification flow. Public administrator registration was rejected.
- Ran the Next.js production build, ESLint, backend syntax checks, and browser integration against real PostgreSQL. Checked registration, verification and resend cooldown, role routing, unauthorized workspace and case access, account settings, session revocation, and end-to-end case, document, chat, and lawyer-review regressions.
- Used a local email capture service for verification and reset. Production Resend delivery, hosting, and database changes require deployment access. The native Prisma download remained blocked in this environment, so Prisma Client generation used the matching npm generator and migration SQL was exercised with PostgreSQL directly.


# CaseRoute Stage 2

- Lawyer profiles include jurisdiction, location, experience, qualifications, a private license number and credential image, biography, and availability. Review decisions and reasons are recorded. Recommendations require email verification, complete credentials approved by a CaseRoute administrator, availability, and current eligibility. This is administrator review rather than an independent bar council check.
- Case drafts can be saved, edited, and submitted. A deterministic keyword and deadline service provides category and urgency suggestions with a confidence indicator. Clients can correct the category. Urgency and tracked legal dates are screening and tracking aids.
- Ranked recommendations use configured weights for specialization, experience, jurisdiction, location, and workload. The UI shows the score and its inputs, with an explicit empty state.
- PostgreSQL enforces one pending lawyer request per case. Assignment requires a still-eligible recipient and recorded conflict clearance, and uses a transaction. Conflict screening compares normalized opposing-party names with names from the recipient's existing and previous engagements. Only the possible-match flag reaches the request UI.
- The lifecycle service records actor, timestamp, and transition. The case workspace supports milestones, deadlines, hearing dates, public updates, private lawyer notes, resolution summaries, and closure. Administrators receive recent case metadata for exception handling, while participants retain access to case content.
- The migration maps previously unassigned pending cases into Awaiting Lawyer Assignment and keeps existing records, assignments, and messages. Existing lawyers default to unavailable until they set their availability and complete the required profile fields.

## Stage 3 dependencies

Private S3-compatible storage, WebRTC audio calling, and broader operational hardening remain later work. The current document payloads remain in PostgreSQL with participant access checks. The existing deployment must apply the Stage 2 migration and regenerate Prisma Client before restarting the API and frontend.

## Stage 2 verification results

- Applied all migration SQL to a fresh PostgreSQL database and applied Stage 2 separately to a copy of the populated Stage 1 database. Verified the legacy pending-case mapping and preservation of resolved cases and existing messages.
- Ran the Next.js production build, ESLint, backend syntax checks, and both deterministic classification tests.
- Ran the browser workflow with real PostgreSQL and local email capture. Verified registration and email verification, credential submission and administrator approval, category assessment, empty and populated recommendations, request decline and withdrawal, concurrent request exclusion, conflict screening, assignment, visible progress, private notes, hearing dates, resolution, closure, and administrative reopening.
- Verified access restrictions for unauthorized actions and administrator case content, and exclusion of suspended and unavailable lawyers. Production deployment and live email delivery remain unverified.
