<div align="center">

# ⚖️ CaseRoute

### AI-Powered Legal Marketplace & Case Management

*Streamlining the connection between clients and legal professionals through intelligent structuring and secure communication.*

[![Next.js](https://img.shields.io/badge/Next.js-16-black?style=flat-square&logo=next.js)](https://nextjs.org/)
[![Node.js](https://img.shields.io/badge/Node.js-24+-339933?style=flat-square&logo=node.js)](https://nodejs.org/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-Latest-4169E1?style=flat-square&logo=postgresql)](https://www.postgresql.org/)
[![Socket.io](https://img.shields.io/badge/Socket.io-Realtime-010101?style=flat-square&logo=socket.io)](https://socket.io/)
[![Prisma](https://img.shields.io/badge/Prisma-ORM-2D3748?style=flat-square&logo=prisma)](https://www.prisma.io/)

</div>

---

## 📋 Table of Contents

- [Overview](#-overview)
- [Key Features](#-key-features)
- [System Architecture](#-system-architecture)
- [Tech Stack](#-tech-stack)
- [Database Schema](#-database-schema)
- [Getting Started](#-getting-started)
- [API Endpoints](#-api-endpoints)
- [Screenshots](#-screenshots)
- [Future Enhancements](#-future-enhancements)
- [Author](#-author)

---

## 🌿 Overview

**CaseRoute** is a full-stack legal technology platform designed to eliminate the friction in finding legal representation. By leveraging a simulated AI document structuring architecture, the application parses client case descriptions to automatically generate categorizations and assess urgency — putting the right lawyer in front of the right client, faster.

The platform bridges the gap between clients and legal professionals through three core pillars:

- **Intelligent Matching** — Asymptotic algorithmic ranking of lawyers by specialization, experience, and availability.
- **Secure Document Vault** — A high-capacity evidence hub for uploading, viewing, and managing sensitive legal files.
- **Real-Time Communication** — A live chat environment powered by Socket.io for immediate client-lawyer collaboration.

---

## ✨ Key Features

| Feature | Description |
|---|---|
| 🔐 **Role-Based Registration** | Public signup supports Clients and Lawyers, with Bcrypt hashing, email verification and role dashboards. Administrators are provisioned through trusted operations. |
| ⚖️ **Smart Case Submission** | Simulated AI logic analyzes case descriptions and automatically assigns legal categories and urgency flags. |
| 🛡️ **Secure Document Vault** | Private S3-compatible evidence storage, ClamAV scanning, participant-only access, preview, download and deletion. Up to five files per request, 10 MB each; legacy Base64 downloads remain supported. |
| 🔄 **Algorithmic Matchmaking** | Dynamic ranking of lawyer profiles based on specialization, experience, and current case load. |
| 💬 **Collaborative Workspace** | Real-time communication powered by Socket.io, featuring persistent message history between client and assigned lawyer. |
| 📊 **Real-Time Timeline** | Live client dashboard and case roadmap: assignment, lifecycle status, public progress notes, milestones, hearings, deadlines and scanned evidence counts update through authenticated Socket.IO events without page reload. |
| 🔒 **Role-Based Access** | Strict routing and fully customized dashboards for Clients, Lawyers, and System Admins. |

---

## 🏗️ System Architecture

CaseRoute follows a decoupled **Client-Server** architecture optimized for real-time state management:

```
┌─────────────────┐     ┌─────────────────┐     ┌─────────────────┐
│   Frontend      │────▶│   Backend       │────▶│   Database      │
│   (Next.js)     │     │   (Express)     │     │   (PostgreSQL)  │
│                 │◀────│                 │◀────│                 │
│ • Role UI       │     │ • Match Logic   │     │ • User Profiles │
│ • Vault Access  │     │ • Vault API     │     │ • Documents     │
│ • Live Chat     │     │ • Socket.io     │     │ • Chat History  │
└─────────────────┘     └────────┬────────┘     └─────────────────┘
                                 │
                        ┌────────▼────────┐
                        │   AI Layer      │
                        │  (Mock Logic)   │
                        │ • Categorize    │
                        │ • Urgency Flags │
                        └─────────────────┘
```

- **Frontend (Next.js):** Handles role-based UI rendering, file uploads to the vault, and the dynamic case timeline via Tailwind CSS.
- **Backend (Express):** Performs request validation, orchestrates the matchmaking algorithm, and manages WebSocket connections.
- **AI Layer (Mock Service):** Uses deterministic keyword and deadline classification with confidence and client category confirmation; this is a screening aid rather than a live AI model.
- **Database (PostgreSQL via Neon):** Stores user metadata, raw case details, and manages relational data through Prisma ORM.

---

## 🛠️ Tech Stack

| Component | Technology |
|---|---|
| **Frontend** | Next.js 16 (App Router), React, Tailwind CSS |
| **Backend** | Node.js, Express.js |
| **Real-Time** | Socket.io |
| **Database** | PostgreSQL, Prisma ORM |
| **State Management** | Zustand |
| **Icons** | Lucide-React |
| **Deployment** | Vercel (Frontend), Render (Backend) | case-route.vercel.app 

---

## 🗄️ Database Schema

The application uses a relational schema fully managed by Prisma ORM:

The authoritative schema is [backend/prisma/schema.prisma](backend/prisma/schema.prisma).
It includes users and revocable sessions, lawyer profiles and verification records,
cases and assignment requests, conflict screenings, status history, public/private
updates, milestones, documents, messages, calls, audit logs and assistant history.
Case states are Draft, Submitted, Under Assessment, Awaiting Assignment, Assigned,
In Progress, On Hold, Resolved, Closed and Cancelled. New document bytes are stored
in private object storage; PostgreSQL stores their metadata and access history.

---

## Getting started

Use Node.js 24 and PostgreSQL. Copy `backend/.env.example` to `backend/.env` and
`frontend/.env.example` to `frontend/.env.local`. Use your local PostgreSQL URL
and set `FRONTEND_URL` to the frontend origin. Email verification and password
recovery support Brevo and Resend. For Brevo, set `AUTH_EMAIL_PROVIDER=brevo`,
`BREVO_API_KEY` and `BREVO_FROM_EMAIL` to the email address verified in Brevo.
On CaseRoute's production Render service, Brevo and the live frontend origin
are the defaults. Other environments default to Resend, which uses
`RESEND_API_KEY` and `RESEND_FROM_EMAIL` from a verified sender domain.
The local environment example explicitly selects Brevo. Set its API key and verified sender in secure environment settings; never commit credentials. Configure test email capture separately when running automated checks.

On a new database, run these commands in `backend`:

```sh
npm ci
npx prisma migrate deploy
npx prisma generate
npm run dev
```

In a second terminal, run these commands in `frontend`:

```sh
npm ci
npm run dev
```

The frontend listens on port 3000 and the API listens on port 5000 by default.

### Upgrading an existing database

Back up the database and inspect the existing schema against the baseline
migration before adopting Prisma migration history. If the core tables already
exist and match that baseline, mark only `202611290000_baseline` as applied with
`npx prisma migrate resolve --applied 202611290000_baseline`, then run
`npx prisma migrate deploy`. The following compatibility migration adds the
previous lawyer review and chat retry columns when necessary. Do not baseline
an empty database or blindly mark a mismatched database as applied.

Run the migrations and regenerate Prisma Client before restarting both app
services. Existing users sign in with their usual credentials, then verify
their email. Old stateless login tokens require a fresh sign-in. Create admin
accounts through a trusted database or operations workflow. Public signup
accepts clients and lawyers only.

See [implementation status](IMPLEMENTATION_STATUS.md) for what has been built
and the remaining stage dependencies.

---

## Core API

The workflow endpoints require a verified session. Case contents are restricted to participants. Administrators use the case oversight endpoint for status and permitted exceptional actions.

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/api/auth/login` | Create a revocable session |
| POST | `/api/workflow/assessment` | Preview a rule-based category, confidence, and urgency |
| POST | `/api/workflow/cases` | Save a draft or submit a reviewed case |
| GET | `/api/workflow/cases/:caseId` | Read case progress, milestones, and visible updates |
| GET | `/api/workflow/cases/:caseId/recommendations` | Get scores and reasons for eligible lawyers |
| POST | `/api/workflow/cases/:caseId/requests` | Open a lawyer request |
| POST | `/api/workflow/requests/:requestId/:action` | Withdraw, decline, screen, or accept a request |
| POST | `/api/workflow/cases/:caseId/transition` | Apply an authorized case transition |
| GET | `/api/admin/case-oversight` | Read recent case metadata and available admin actions |

Run `npm test` in `backend` for unit and integration checks. Set a dedicated migrated `ASSISTANT_TEST_DATABASE_URL` to run all database-backed checks. Deployment and migration instructions are above.

---

## Current feature audit

See [the README feature and screenshot audit](docs/current-feature-audit.md) for
screen mappings, live tracking behavior, verification and production service dependencies.
The screenshots below are original design references. The current interface uses
the requested cream, teal/light surfaces and black text, with expanded workflows.
Their old “end-to-end encrypted” vault caption is not a current security claim:
server-side scanning and private object storage are not end-to-end encryption.

## 📸 Screenshots

| Screen | Preview |
|---|---|
| Sign Up Screen | ![Sign Up Screen](./screenshots/signup.png) |
| Login Screen | ![Login Screen](./screenshots/login.png) |
| Client Dashboard | ![Client Dashboard](./screenshots/client-dashboard.png) |
| New Case Submission | ![New Case Submission](./screenshots/new-case.png) |
| Case Details & Timeline | ![Case Details](./screenshots/case-details.png) |
| Lawyer Dashboard | ![Lawyer Dashboard](./screenshots/lawyer-dashboard.png) |
| Lawyer Profile | ![Lawyer Profile](./screenshots/lawyer-profile.png) |
| Live Chat Environment | ![Live Chat](./screenshots/live-chat.png) |
| Admin Dashboard | ![Admin Dashboard](./screenshots/admin-dashboard.png) |

## 🔮 Future Enhancements

- 🧠 **Live AI Integration** — Replace the mock architecture with live OpenAI or Gemini endpoints for advanced NLP-powered document summarization and case analysis.
- 💳 **Payment Gateway** — Stripe integration for processing legal consultation fees securely.
- 📹 **Video Consultations** — WebRTC implementation for secure, in-browser video meetings between clients and lawyers.
- 📧 **Notification System** — A persistent notification center and case-change emails. Live case updates, chat events and unread message counts already exist; case-change emails are not implemented.
- 🌍 **Multi-language Support** — Localization for broader accessibility across different jurisdictions.

---

## 👨‍💻 Author

**Muhammad Zain Abbas**

> *Computer Science Student · Full Stack Developer & Aspiring Machine Learning Engineer*
>
> Passionate about building robust, practical software solutions that prioritize structural correctness and intelligent algorithmic design.

📧 [iamzainabbass@gmail.com](mailto:iamzainabbass@gmail.com)
🐙 [GitHub](https://github.com/ZainAbbas-dev)

---

<div align="center">

*If you found this project useful, consider giving it a ⭐ on GitHub!*

</div>

## Stage 3 service configuration

### Documents and quarantine

Provision a private S3-compatible bucket. Disable public access and keep the
application identity limited to the dedicated `documents/` prefix. New uploads
are limited to five files per request and 10 MB per file. Store the database and
object storage backups securely. In production, enable bucket encryption and
use `S3_SSE=AES256` or the encryption option supported by your provider.

For local development, run PostgreSQL, an authenticated S3-compatible service
such as SeaweedFS or MinIO, and ClamAV. Keep their ports on the loopback
interface. Create a private bucket, set the `S3_*` values, and set `CLAMAV_HOST`
and `CLAMAV_PORT` to the reachable `clamd` socket. Local S3 deployments without
a key manager may clear `S3_SSE`; that local setup does not test production
encryption. Use an S3 endpoint address the browser can reach for signed links.

Run from `backend` with the normal backend environment loaded:

```sh
node scripts/documents-maintenance.js migrate
node scripts/documents-maintenance.js cleanup
```

Migration checks type and signature, scans the file, verifies stored bytes,
and only then clears the old payload. Unsupported or unscanned legacy files
stay readable as downloads for case participants and require review. Schedule
cleanup regularly. It retries quarantined scans and removes rejected, deleted,
failed, and unreferenced objects after the applicable retention period. Keep
ClamAV signatures updated. Access logs record the issue of a 60-second signed
link; once issued, possession of the link is enough until it expires.

### Audio calling

Use HTTPS in production and configure `WEBRTC_ICE_URLS` with STUN and TURN URLs.
Configure scoped TURN credentials with `WEBRTC_TURN_USERNAME` and
`WEBRTC_TURN_CREDENTIAL`. Browsers must receive TURN credentials to connect;
use limited-scope credentials with an appropriate expiry and restrict relay
capacity. Incoming call controls appear while the participant has the case
conversation open. The app does not record audio.

### Pakistani legal information assistant

Set `OPENAI_API_KEY` on the API. OpenAI requests default to `gpt-4.1-mini`.
Use `LEGAL_AI_MODEL` to override the model. When setting a custom
`LEGAL_AI_BASE_URL`, specify an OpenAI-compatible model that supports JSON
responses. The bundled starter corpus covers Article 10A, checked against
printed page 10 of the supplied 2025 Ministry of Law and Justice edition of
the Constitution. Set `LEGAL_SOURCES_FILE` to override it with an
operator-reviewed JSON file containing records
with `title`, `url`, `excerpt`, and `reviewedAt` (an ISO review date). Use exact
excerpts from relevant official Pakistani sources and verify the current text
of each provision. The API accepts HTTPS citations from its official-domain
allowlist, and sources must have been reviewed within the past year. Maintain
the corpus as laws change.

The assistant validates that displayed legal quotations occur in the reviewed
corpus. Answers are extractive. The provider receives the user-authored
assistant question and recent questions from that thread after consent. Case
documents, case records, and case messages are kept out of that request.

## Release verification

Run `npm test` in `backend`. Set `ASSISTANT_TEST_DATABASE_URL` to a dedicated,
migrated test database to include the HTTP integration test. The test starts
a local OpenAI-compatible fixture and creates synthetic accounts. Its cleanup
targets only those fixtures. The frontend checks are `npm test`, `npm run lint` and
`npm run build`. The backend suite also includes authentication/Brevo contract tests,
case workflow validation and PostgreSQL-backed lifecycle/chat/call-signaling checks.
Set `ASSISTANT_TEST_DATABASE_URL` to a dedicated migrated database for all database
integration tests; without it, those tests are explicitly skipped. Tests use ports
5101 and 5102 for temporary API servers. Audio tests cover signaling, not real microphone
or TURN connectivity. Live Brevo delivery and S3/ClamAV uploads require separate
credentialed service checks before deployment. The GitHub verification workflow provisions a separate test
database and runs these checks.

For an existing Render service connected to GitHub, use branch `main`, root
directory `backend`, Node 24, build command `npm ci --include=dev && npm run build`,
start command `npm start`, and health check path `/readyz`. Before starting the
new release, apply the pending migrations to the production database using the
upgrade steps above. Keep the Vercel project on branch `main` with root directory
`frontend`.

The API exposes `/healthz` for process liveness and `/readyz` for database
connectivity and required schema checks. Set `FRONTEND_URL` to the exact frontend origin for API and
Socket.IO requests. Use HTTPS and preserve WebSocket upgrades in production.
Back up PostgreSQL and the private bucket together, retain object versions
where supported, and periodically verify that restored metadata points to
the correct restored objects before opening the service for writes.

The assistant release checks require a verified provider credential, a reviewed
Pakistani corpus, and a human check of the cited excerpts against the current
official documents. Local tests use synthetic material and exercise the
integration contract. Provider requests have a 20-second default timeout,
configurable through `LEGAL_AI_TIMEOUT_MS`. The API enforces five requests per
minute per verified client through PostgreSQL, including concurrent requests.

### Separate accounts in browser tabs

Authentication uses tab-scoped sessionStorage. A client and a lawyer can sign in
in different tabs of the same browser; refreshing or signing out of one tab does
not replace the other tab's identity. A new independent tab requires sign-in,
and closing a tab ends its local session. Existing shared localStorage logins are
not imported automatically: sign in once in each tab after this upgrade.
