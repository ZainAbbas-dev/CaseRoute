# CaseRoute verification

The README screenshots are the visual reference. Authentication uses centered rounded cards; client cases use a header and case cards; case details use a horizontal stage timeline; chat uses incoming/outgoing message bubbles. The palette is cream/off-white with grey controls. Additional existing workflow controls remain available.

## Automated checks

Run with Node 24 and a dedicated PostgreSQL database containing the repository migrations:

```sh
cd backend
ASSISTANT_TEST_DATABASE_URL="<dedicated-test-database-url>" npm test
cd ../frontend
npm test
npm run lint
npm run build
```

Never point integration tests at production. Tests create and clean synthetic fixtures. The workflow and chat integration tests temporarily listen on ports 5101 and 5102. Database integration tests explicitly skip when the test URL is absent. CI provisions PostgreSQL and supplies the URL.

| Area | Verified checks |
| --- | --- |
| Authentication | Input validation, normalized email, hashed passwords, role restrictions, invalid credentials, account-enumeration response consistency |
| Password recovery | Brevo request contract, link origin, hashed token, expiry, single use, password change, session revocation, failed-delivery token cleanup; provider mocked |
| Cases | Draft-field limits, record IDs, impossible dates, assessment, submission, participant access, status permissions, history and resolution |
| Matching | Eligibility filters, jurisdiction, scoring, conflict screening before assignment |
| Progress | Milestones, completion, public updates and private-note visibility |
| Administration | Role enforcement, stats, reopening resolved/closed cases |
| Communication | Real Socket.IO delivery, persistence, retry deduplication, read receipts, membership restrictions, closed-case write protection |
| Audio | Call start/accept/end and offer signaling through real sockets; internal metadata excluded |
| Documents | Type/signature validation, fail-closed scanning, metadata access restrictions |
| Assistant | Grounded citations, privacy, provider fixtures, quotas, deletion, provider failure behavior |
| Frontend | Stored-session recovery and invalid storage, email/name/password constraints, lint and production build |

Current-instance results: 32 backend tests and four frontend tests passed, with no skipped tests when the dedicated test URL was supplied. Browser checks at 1440px and 390px covered login, signup, forgotten/reset password, all role dashboards, new case, case detail, chat and lawyer profile. Authenticated checks used synthetic accounts and the local API; no JavaScript page errors or horizontal overflow remained.

## External deployment prerequisites

- Set `AUTH_EMAIL_PROVIDER=brevo`, `BREVO_API_KEY`, a Brevo-verified `BREVO_FROM_EMAIL`, and the exact deployed `FRONTEND_URL`. A mocked provider test does not prove live delivery.
- Configure private S3-compatible storage and ClamAV before validating real uploads, quarantine and signed downloads.
- Verify microphone permissions and STUN/TURN connectivity on HTTPS for real audio.
- Supply live AI credentials and review the legal source corpus before validating provider answers.
- Standard Prisma client generation, all seven migrations via `prisma migrate deploy`, and migration status passed on a fresh release-verification database after the Prisma network grant was applied. All 32 backend tests passed against this database with zero skipped tests.
- The supplied Brevo key returns HTTP 403 `permission_denied` on the sender-list operation; the response identifies a key restriction. A verified sender has not been established. Recovery contract tests pass, but live email delivery is not verified.
- Production website/API HTTP checks are blocked by the cloud network policy. The production hosts have been added to the environment draft; applying that change is required for direct live smoke tests.

Reusable install/start instructions, Brevo requirements, and Prisma/Brevo network destinations were saved in the cloud environment draft. Review/save those settings and publish the environment to use them in new tasks. Draft persistence does not apply or publish runtime settings. Deployment is triggered by pushing the verified changes to the connected GitHub main branch; live external-service verification remains subject to the prerequisites above.

## Authentication transport follow-up

The live public login, signup, forgot-password and reset-password pages rendered at desktop and mobile widths. A browser login attempt from the cloud machine failed at the API request boundary. Direct authentication requests returned HTTP 429 / a Cloudflare challenge without API CORS headers. This is observed from this machine; it does not establish that every visitor receives the same response. No challenge was bypassed.

Authentication requests now have a 20-second timeout and are never retried automatically. Rate-limited HTML responses, network failures and timeouts produce useful messages and release the submit button. Seven frontend tests pass, including real stalled HTTP request handling; a browser regression check reproduces a rate-limited response and verifies recovery. These changes do not remove the hosting challenge or Brevo IP policy.

The published cloud settings make the production website and readiness endpoint reachable (HTTP 200), and sender/origin variables are now present. Cloud settings do not change the Render service's environment variables. Brevo still requires an account security change to permit changing server egress IPs. Further rejected Brevo probes have been stopped to avoid more authorization alerts. The user explicitly requested allowing all server IPs; that account change has not been performed because the shared-browser controller fails before opening an account page and no Brevo account-management capability is connected.

## Deployment-origin CORS regression

The reported browser error used the immutable `case-route-2v8hkdiqa-iamzainabbass-gmailcoms-projects.vercel.app` origin. The backend previously accepted only the canonical frontend and configured `FRONTEND_URL`, so preflight for the supplied deployment link did not receive CORS headers. The shared HTTP/Socket.IO origin policy now also accepts HTTPS immutable CaseRoute deployment URLs scoped to the existing Vercel owner. It does not permit arbitrary Vercel origins, HTTP deployment origins, suffix lookalikes or other owners. The real HTTP preflight regression failed before this change and passed afterward. Use https://case-route.vercel.app as the canonical user link.

## Lawyer approval and case assignment verification

The PostgreSQL-backed lifecycle test now starts with an unapproved lawyer. It verifies that the lawyer is absent from recommendations before approval, appears in the admin verification queue after credentials are supplied, and can be approved only by an admin. It then exercises recommendations, client requests, rejection of acceptance before conflict clearance, assignment after acceptance, conversations visible to both participants, and outsider chat denial. It also checks admin reassignment and removal of the previous lawyer's case-message access. The full backend suite passed: 33 tests, zero skipped, against the separate local verification database.

A read-only production check of the dedicated test lawyer found approval false, availability false, and missing Bar ID/license/qualifications/jurisdiction. Its email is verified. These fields explain why it is not eligible for recommendations. This verification did not approve the production lawyer, fabricate professional credentials, or assign production cases.

## Discoverable lawyer approval

Unverified lawyers with no uploaded Bar ID now remain visible in the admin Verification Queue. The Lawyer Registry links eligible review states to the individual review card. Review cards show explicit Approve lawyer and Reject buttons. Approval remains disabled while Bar ID, license number, qualifications or jurisdiction are missing, with the missing fields listed. The backend still rejects incomplete approvals. A browser check covers registry navigation, disabled incomplete approval and successful completed-profile approval; the database-backed integration test covers incomplete profiles remaining visible while approval is rejected.

## Session-check navigation flash

The dashboard no longer ties its verified state to one pathname. The first dashboard entry still waits for a server-validated session. Later permitted navigation renders immediately using that verified token/identity while session revalidation runs in the background. Role-specific routes are checked synchronously against the verified identity; a different token requires verification again. A 401/403 clears the verified state and stored credentials and redirects to login. Temporary revalidation errors show a retry notice without unmounting the current page.

The browser regression reproduced the original loading-screen replacement, then passed after the fix with the second session response held pending. Additional browser checks verify preservation of unsaved form input during a temporary error, recovery through Retry, and logout on session expiry. Unit checks cover role boundaries, prefix lookalikes, unverified identities and shared routes. All 10 frontend tests, lint and production build passed. Server-side authorization is unchanged.

## README parity and realtime case tracking

Audited all nine README screenshot references and the current feature table;
recorded mappings and operational dependencies in current-feature-audit.md.
Corrected outdated README versions, public admin registration, Base64 storage
limits and the historical vault encryption caption. Added missing registry
specialization/experience fields and client case overview progress summaries.

Implemented authenticated per-user Socket.IO case invalidations after committed
workflow and document changes. Dashboard lists, case status/history, public
updates, milestone completion, document counts and admin oversight refresh in
place. Unassigned clients subscribe too. Reconnect/focus and bounded fallback
refresh recover missed events; private notes are excluded from client events.
Per-send session checks exclude revoked sessions and unrelated accounts.

Verification: 33 backend tests passed on the dedicated migrated PostgreSQL
database, with zero skipped; 10 frontend tests, lint and Next production build
passed. Extended lifecycle/socket integration covers unassigned tracking,
participant isolation, private-note notifications, progress summaries and session
revocation. The real Chromium two-page regression passed status/public progress,
milestone completion, offline recovery and admin reassignment, with no page
reloads, page errors or mobile overflow. It now runs in the GitHub CI workflow.
Production external-service verification is distinct: workspace credentials for
S3/ClamAV/TURN/live AI were absent, so those service checks are not claimed.

## Dashboard loading and repeat navigation

Replaced visible Loading/Checking-session text with shared static placeholders
across dashboard resources and reset-password suspense. Dashboard links explicitly
prefetch routes. Client case overviews and message lists reuse memory-only,
15-second session-scoped snapshots while fetching fresh data. Snapshots clear on
session changes and live case invalidation; they do not persist across reloads.
Initial session verification, expired-session redirects and error messages remain
active. This improves repeat navigation; first visits still depend on network and
API response times and may show a placeholder.

Verification: frontend unit checks cover cache session isolation, expiry and
invalidation. Browser navigation checks hold fresh responses to verify existing
case content appears immediately, verify session retries preserve form input,
and verify expired sessions redirect and clear credentials. Frontend lint and
production build passed.

## Administrator assignment controls

Added administrator-only candidate listing and transactional case allocation,
with approved/email-verified lawyer checks, suspension and strike restrictions,
required reason/review acknowledgement, conflict rejection, duplicate assignment
protection, history/audit entries and live participant updates. Added visible
lawyer selection and Assign lawyer controls to awaiting-assignment case rows.
HTTP integration covers client denial, invalid acknowledgement/candidate,
unapproved/suspended lawyer rejection, conflict rejection, concurrent requests
(200/409), and resulting client status/history. The Chromium realtime regression
now starts with an unassigned case and allocates it through the actual admin form
before verifying live progress, offline recovery and reassignment.

## Sticky workspace header and account photos

The shared workspace header now sticks at the viewport top across client,
lawyer and administrator routes, including analytics. Account settings support
previewing, saving, changing and removing PNG/JPEG/WebP photos up to 1 MB.
Photos are validated server-side by size, encoding, MIME and raster signatures,
stored in the account avatar column, returned with authenticated account/session
responses and rendered in the header. Existing avatars default to null.
Migration 202611290006_account_avatar is additive.

Verification: 34 backend tests passed, including raster validation and actual
client/admin account save/session/database persistence; malformed images return
400 and role fields cannot be changed through account settings. Lint and Next
build passed. The dedicated PostgreSQL/Chromium regression verified all three
roles at desktop/mobile widths after scrolling analytics, plus client/admin
photo upload, header rendering, reload persistence and removal. This browser
regression is included in the GitHub verification workflow.

## Independent accounts in browser tabs

Moved stored identity/token, API authorization, session validation, account saves,
chat sockets and dashboard snapshots from shared localStorage to tab-scoped
sessionStorage. Existing shared credentials are not used as a fallback; explicit
sign-in clears their legacy keys. Browser storage does not override server-side
session or role verification. New independent tabs require sign-in.

The real Chromium regression uses one browser context and two tabs (not separate
contexts), performs actual client/lawyer login through the UI, refreshes each tab
twice, injects stale legacy shared identity, and signs out the client. Both tabs
retain their own account/token on refresh, legacy identity is ignored, and the
lawyer remains signed in after client logout. The regression runs in CI alongside
updated realtime and account-photo checks. Frontend unit tests, lint and
production build passed.
