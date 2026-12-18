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
