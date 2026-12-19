# Current README feature and screenshot audit

This audit covers the README's current features and all nine screenshot references.
Payments, video consultation, localization and a persistent notification center
remain future scope, as agreed. Earlier stage reports in IMPLEMENTATION_STATUS.md
are historical; the current source and this audit describe this release.

## Current features

| README feature | Implementation and checks | Operational dependency |
| --- | --- | --- |
| Role registration and access | Client/lawyer signup, validation, bcrypt passwords, email verification, revocable sessions, server-side role and participant checks. Public admin signup is rejected; trusted admin provisioning is supported. Auth contract and access tests cover these restrictions. | Verified Brevo sender and API key for verification/reset delivery. |
| Case submission and classification | Draft/edit/submit, rule-based category and urgency assessment with confidence, client confirmation, full lifecycle history. HTTP integration covers submission to closure and reopening. | Migrated PostgreSQL. Classification is deterministic, not a live AI model. |
| Matchmaking | Approved, available, eligible lawyers ranked by specialization, experience, jurisdiction, location and workload. Conflict screening and transactional acceptance guard assignment. Unit and lifecycle integration checks cover ranking and eligibility. | Lawyers must complete credentials, obtain administrator approval and enable availability. |
| Document vault | Private S3 objects, signature/type checks, quarantine and ClamAV, preview/download/delete, access audit, legacy downloads and maintenance. Only case participants can access files. Upload limits are five files, 10 MB each. | Private bucket, S3 credentials, reachable scanner, maintenance schedule. Production upload/scanning is not established by unit tests or this release. |
| Collaborative workspace | Persistent Socket.IO chat, recipient isolation, unread counts, typing/read receipts, attachment references and reconnect support. Chat integration tests cover persistence, membership and audio signaling. | HTTPS; TURN/STUN required for dependable cross-network audio. Real microphone/relay behavior is separate from signaling tests. |
| Realtime case timeline | One authenticated progress connection per dashboard. Committed workflow mutations invalidate the client and lawyer list/detail, milestones, public updates and administrator oversight. Initial/unassigned cases also subscribe. No page reload is required. | Backend and frontend must both run this release; WebSocket upgrades or Socket.IO polling must be allowed. |
| Customized dashboards | Client case overview and progress, lawyer requests/profile/cases, admin totals/registry/approval/oversight; shared navigation/account settings. Browser regression covers client live tracking; earlier screen checks are recorded in verification.md. | Valid verified role session. |

## Screenshot mapping

| Original reference | Current screen and parity |
| --- | --- |
| signup.png | `/signup`: CaseRoute icon/name, professional placeholders, required markers, confirmation, client/lawyer roles and validation. |
| login.png | `/login`: branded login, validation, forgot password and signup links. |
| client-dashboard.png | `/dashboard/user`: case list/status/date, details/chat links; now also public progress, completed/total milestones, next tracked date and scanned evidence count. |
| new-case.png | `/dashboard/user/new-case`: title, category choice visible before assessment, description, draft submission and assessment; suggested category appears for review and can be changed before submission. Location/jurisdiction/opposing-party/date fields extend the original design. |
| case-details.png | `/dashboard/user/case/:id` and lawyer case workspace: status roadmap, description, lawyer, documents, chat entry, timeline, milestones and public/private updates. Scanned evidence readiness is counted separately from lifecycle status. |
| lawyer-dashboard.png | `/dashboard/lawyer`: assigned cases, incoming requests, conflict screening, profile link and eligibility. Requests replace unrestricted direct assignment to enforce client selection and conflict clearance. |
| lawyer-profile.png | `/dashboard/lawyer/profile`: photo, specialization, experience, city, qualifications, license, jurisdiction, biography, availability and credential image. |
| live-chat.png | `/dashboard/chat/:id`: persistent participant chat with message history, search, read receipts and audio controls. |
| admin-dashboard.png | `/dashboard/admin`: totals and registry including specialization, experience, rating, strikes, review/approval actions; verification queue and case oversight. |

The original blue/white colors have been replaced by the user's chosen cream,
teal/light surfaces and black text. These screenshots are historical visual
references, not production screenshots. Their “end-to-end encrypted storage”
caption is inaccurate for a server-scanned vault and is not a supported claim.
Private bucket encryption must be configured at the storage provider.

## Live tracking behavior and privacy

Workflow changes publish only `{ caseId }` after a successful committed mutation.
Recipients are the client, current lawyer, relevant request recipient, previous
lawyer on reassignment (to invalidate access), and verified administrators.
Every socket is authenticated on connection and its session is checked again
before a notification. Unrelated accounts receive no events; revoked sessions
are disconnected. The browser reloads the authorized HTTP snapshot, so events
never carry descriptions, private notes, document bytes or screening contents.
Private lawyer notes and conflict-screening changes do not notify clients.

Public updates, assignment requests/acceptance, status transitions, milestones,
completion, document upload/deletion and admin reopening/reassignment trigger
refreshes. Reconnection and window focus recover missed updates. A disconnected
connection falls back to 15-second refresh; a 60-second reconciliation also picks
up background document maintenance changes. “Live updates connected” reports
connection state rather than guaranteeing an uninterrupted network.

Milestone progress is completed milestones divided by total milestones. It does
not estimate a legal case's likelihood of success or percentage of legal work.
Only AVAILABLE, nondeleted scanned files count as evidence ready; this is not a
legal sufficiency decision. All dates and notes remain tracking aids.

## Reproduce verification

Use a dedicated migrated database. Never point fixture tests at production.
Run backend and frontend unit/integration checks as described in README.
The GitHub verification workflow also runs the two-page browser check. Locally,
run `npm ci` and `npx playwright install chromium` in frontend, start the API and
frontend against the same dedicated database, and run:

```sh
ASSISTANT_TEST_DATABASE_URL=postgresql://USER:PASSWORD@localhost:5432/TEST_DB \
node scripts/verify-realtime.cjs
```

Defaults are API `http://localhost:5000`, frontend `http://localhost:3001`, and
Playwright Chromium; override with TEST_API_URL, TEST_FRONTEND_URL and
CHROMIUM_PATH (`/usr/bin/chromium` for the workspace browser). Set the API's FRONTEND_URL to the test frontend origin. The script
uses synthetic accounts, cleans its fixtures and checks status/public notes,
private-note exclusion, milestone completion, offline recovery, admin
reassignment, no page reloads, mobile overflow and browser errors.

Production S3/ClamAV, live email delivery, real TURN audio and live legal-AI
provider responses require credentialed service verification. Their secrets
were not supplied to this workspace for this audit. A passing local test does
not establish those external services are configured in production.

## Administrator case allocation

Case oversight now offers an Assign lawyer form for unassigned cases awaiting
assignment. Administrators choose an approved, email-verified, non-banned,
non-suspended lawyer, enter an assignment reason and confirm a suitability and
conflict review. Manual allocation can select lawyers not accepting marketplace
requests; the dropdown identifies that setting explicitly. Automated conflict
matches block direct allocation and require the lawyer screening workflow.
Assignment is transactional, closes pending requests, records an accepted
engagement, writes status history/audit entries and publishes live invalidations.
Clients retain their marketplace request flow. Administrators still cannot read
private case documents, messages or descriptions through oversight.
