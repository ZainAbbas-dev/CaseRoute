# CaseRoute Stage 1

The existing Next.js, Express, Prisma, PostgreSQL, and Socket.IO application is the basis for the rebuild. Stage 1 adds an English public landing page, the existing teal design across the authentication flow, desktop workspace navigation, and shared account settings for clients, lawyers, and administrators.

## Implemented

- Client and lawyer registration, password hashing, database-backed 24-hour bearer sessions with hashed tokens, server-side logout, and session revocation on password reset.
- Explicit, single-use email verification with a one-hour validity period. Existing accounts retain their records and can sign in to request verification before using case data.
- Session and role checks on workspace routes. Backend authorization protects case and document access, case resolution, marketplace access, chat, lawyer profiles, and admin actions.
- An initial migration, a compatibility migration, and additive migrations for authentication and future workflow data. The new data structures cover verification reviews, case requests, conflicts, case history, conversations, calls, and audit logs. Existing document and message records remain linked to their cases.

## Operational requirements

Set the backend and frontend variables listed in their respective `.env.example` files. Email checks use a controlled local recipient and provider stub. Production requires a verified Resend sender. Apply the migrations and regenerate Prisma Client before deploying both services.

## Stage 2 dependencies

The existing case submission still uses placeholder categorization and urgency values. The full matching and case-request workflow, conflict screening, detailed case lifecycle and history, S3-compatible storage, WebRTC calling, persisted workflow auditing, and expanded role analytics require later implementation. Legacy document payloads stay in PostgreSQL with member authorization. Session bearer tokens are stored in browser storage for the existing split frontend/API deployment. Deployment-level rate limiting and a same-origin cookie session rollout remain open hardening work.

## Verification results

- Applied the SQL migrations to a fresh local PostgreSQL database and the additive migrations to the existing development fixture. An existing account retained its password and entered the verification flow. Public administrator registration was rejected.
- Ran the Next.js production build, ESLint, backend syntax checks, and browser integration against real PostgreSQL. Checked registration, verification and resend cooldown, role routing, unauthorized workspace and case access, account settings, session revocation, and end-to-end case, document, chat, and lawyer-review regressions.
- Used a local email capture service for verification and reset. Production Resend delivery, hosting, and database changes require deployment access. The native Prisma download remained blocked in this environment, so Prisma Client generation used the matching npm generator and migration SQL was exercised with PostgreSQL directly.
