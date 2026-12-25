# CaseRoute UI/UX redesign: audit and plan

This is the Phase 1 audit. It records what the frontend looked like before the
redesign, and the plan the redesign follows.

## 1. Stack, structure, routing and styling (before)

| Area | Finding |
|---|---|
| Frontend | Next.js 16 App Router, React 19, plain JavaScript (`.jsx`/`.mjs`), Zustand auth store, axios, socket.io-client, lucide-react icons, Geist font |
| Backend | Express 5, Prisma 7 + PostgreSQL, Socket.IO, S3-compatible storage, ClamAV, WebRTC signalling, OpenAI-compatible legal assistant |
| Folders | `frontend/src/app` (routes), `frontend/src/components` (2 tiny shared components), `frontend/src/lib` (API base, session, access rules), `frontend/src/store` |
| Routing | File-based App Router. Every workspace page is a client component under `/dashboard`. `dashboard/layout.jsx` checks the session with `GET /api/auth/session` and redirects by role through `lib/dashboard-access.mjs`. |
| Auth | Bearer token in tab-scoped `sessionStorage`; no middleware/cookies. |
| Styling | Tailwind v4 utilities mixed with three CSS modules (`desk`, `workspace`, `auth`). Colours are hard-coded hex values in components (`#075563`, `#f0ebe0`, `#000`…) plus a `--ui-brand-*` teal scale. Body text is pure black on cream. |
| Navigation | One horizontal teal header (`workspace-header.jsx`) per page; links like `/dashboard/lawyer#requests` and `/dashboard/admin#verification` scroll inside one long page. The sidebar in `dashboard/layout.jsx` is rendered but hidden with `display:none`. |

Important correction to the brief: the public home page (`app/page.jsx`) is a
single hero with Sign in and Create account. It has **no header section links
and no anchors**. The "links that scroll to sections of one long page" problem
exists inside the logged-in areas (lawyer and admin dashboards), not on the
public site. The public site therefore needs new pages, not a split.

## 2. Existing features by role

**Visitor**: landing hero; sign up (client or lawyer, select box); sign in;
forgot password; reset password; email verification (send and confirm).

**Client (`USER`)**
- Case list with status, milestones progress, next milestone, latest public update, scanned document count, live chat link
- New case: details form, rule-based assessment (category, confidence, urgency), save as draft, confirm submission
- Case detail: status stages, facts, draft editing, case actions (submit, assess, confirm category, cancel, close), status history, lawyer recommendations with score and reasons, request or withdraw a lawyer, milestones, progress updates, documents
- Documents: upload (≤5 files, 10 MB, PDF/PNG/JPEG, category, description) with progress, preview, download, delete own file, document history
- Messages: conversation list with unread counts; case chat with search, older pages, read receipts, typing, attachments; WebRTC audio calls with history
- Legal information assistant (consent-gated, saved threads, delete)
- Analytics (status, category, monthly, upcoming hearings/deadlines, recent activity)
- Account settings (name, photo)
- Live case updates over Socket.IO with polling fallback

**Lawyer (`LAWYER`)**
- Dashboard metrics, verification status notice
- Incoming case requests: conflict screening, screening decision and notes, accept, decline
- Active and resolved/closed case lists; case detail with lifecycle actions (start, hold, resume, resolve), milestones (add, complete), client-visible updates and private notes, documents
- Professional profile: specialization, experience, city, qualifications, licence, jurisdiction, biography, availability, photo, bar ID image
- Messages, chat, audio calls, analytics, account settings

**Administrator (`ADMIN`)**
- Totals, verification queue (approve/reject with reason), case oversight (assign approved lawyer with conflict confirmation, admin transitions reopen/reassign), user accounts list, lawyer registry (strikes, suspension), analytics, account settings

## 3. Links and sections and where they move

| Old link or section | Where it lived | New page |
|---|---|---|
| Home "Sign in" | `/` header | `/login` (unchanged URL) |
| Home "Create account" / "Get started" | `/` | `/signup` (role choice) |
| Client "My cases" | header → `/dashboard/user` | Split: `/dashboard/user` (dashboard) and `/dashboard/user/cases` (list) |
| Client "New case", "Legal assistant", "Messages", "Analytics" | header | Same URLs, now in the sidebar |
| Lawyer "My cases" | `/dashboard/lawyer` | `/dashboard/lawyer` (dashboard) and `/dashboard/lawyer/cases` |
| Lawyer "Requests" | `/dashboard/lawyer#requests` | `/dashboard/lawyer/requests` (redirect from old anchor) |
| Lawyer "Profile" | `/dashboard/lawyer/profile` | Same URL |
| Admin "Overview" | `/dashboard/admin` | Same URL, overview only |
| Admin "Verification" | `/dashboard/admin#verification` | `/dashboard/admin/verification` (redirect) |
| Admin "Case oversight" | `/dashboard/admin#case-oversight` | `/dashboard/admin/cases` (redirect) |
| Admin "Accounts" | `/dashboard/admin#accounts` | `/dashboard/admin/accounts` (redirect) |
| Admin "Lawyer registry" section | `/dashboard/admin` | `/dashboard/admin/lawyers` |
| "Account settings" avatar | header | Account menu → `/dashboard/account` |
| Case detail "Go to documents" anchor | `#case-documents` | Documents tab on the case page |

Defensive public redirects: `/#about`, `/#how-it-works`, `/#practice-areas`,
`/#find-a-lawyer` and `/#contact` are redirected client-side to the matching
pages (hash fragments never reach the server).

## 4. Final sitemap

### Public
| URL | Page | Status |
|---|---|---|
| `/` | Home (short) | exists, rebuilt |
| `/how-it-works` | How it works (clients / lawyers) | new |
| `/find-a-lawyer` | How lawyers are matched to a case, with the real ranking factors | new (no public directory, see §5) |
| `/practice-areas` | The seven real case categories | new |
| `/about` | About CaseRoute | new |
| `/login` | Sign in | exists, rebuilt |
| `/signup` | Register with "I'm a client / I'm a lawyer" | exists, rebuilt |
| `/forgot-password`, `/reset-password`, `/verify-email` | Account recovery and verification | exist, restyled |
| any unknown URL | 404 | new |

### Client area
| URL | Page | Status |
|---|---|---|
| `/dashboard/user` | Dashboard | exists, rebuilt |
| `/dashboard/user/cases` | My cases | split from dashboard |
| `/dashboard/user/new-case` | Submit a case | exists |
| `/dashboard/user/case/[id]` | Case detail (route, overview, documents, messages, activity) | exists |
| `/dashboard/messages`, `/dashboard/chat/[id]` | Messages | exist |
| `/dashboard/user/documents` | All documents across cases | new (uses existing per-case API) |
| `/dashboard/user/schedule` | Hearings and deadlines ("Appointments") | new (uses existing analytics API) |
| `/dashboard/user/assistant` | Legal information assistant | exists |
| `/dashboard/analytics` | Reports | exists |
| `/dashboard/account` | Profile and settings | exists |

### Lawyer area
| URL | Page | Status |
|---|---|---|
| `/dashboard/lawyer` | Dashboard | exists, rebuilt |
| `/dashboard/lawyer/requests` | Case requests | split from dashboard |
| `/dashboard/lawyer/cases` | Active and past cases | split from dashboard |
| `/dashboard/lawyer/case/[id]` | Case detail | exists |
| `/dashboard/lawyer/clients` | Clients (derived from assigned cases) | new |
| `/dashboard/lawyer/calendar` | Hearings and deadlines | new (analytics API) |
| `/dashboard/messages`, `/dashboard/chat/[id]` | Messages | exist |
| `/dashboard/lawyer/profile` | Professional profile | exists |
| `/dashboard/analytics`, `/dashboard/account` | Reports, settings | exist |

### Admin area
| URL | Page | Status |
|---|---|---|
| `/dashboard/admin` | Overview | exists, slimmed |
| `/dashboard/admin/verification` | Verification queue | split |
| `/dashboard/admin/cases` | Case oversight and assignment | split |
| `/dashboard/admin/lawyers` | Lawyer registry | split |
| `/dashboard/admin/accounts` | User accounts | split |

Existing URLs are kept so that bookmarks, email links and the CI browser
scripts keep working.

## 5. Pages that need backend work (not built)

1. **Public lawyer directory with search and filters, and public lawyer
   profiles** (`/find-a-lawyer` results, `/lawyers/[id]`). No unauthenticated
   endpoint lists lawyers; the only list is `GET /api/workflow/cases/:id/recommendations`,
   which needs a signed-in client and a case awaiting assignment. A public
   endpoint would need a decision about which profile fields may be public.
   `/find-a-lawyer` explains the real matching process instead.
2. **Contact page**. There is no contact endpoint, support inbox or published
   support address. Needs a form endpoint or an approved address. Not built,
   not linked.
3. **Appointment booking / real calendar events**. Only case milestones exist
   (milestone, deadline, hearing). The schedule pages show those; there is no
   booking.
4. **Cross-case documents endpoint**. The client documents page calls the
   existing per-case endpoint once per case. A single endpoint would be faster
   for clients with many cases.
5. **"Hearing" as a case status**. Hearings are milestones, not statuses, so
   the case route uses the real statuses only.

## 6. Design approach

- Tokens in `globals.css` (`--color-*`, `--space-*`, `--radius-*`, type scale)
  exposed to Tailwind through `@theme`. No hex values in components.
- Public Sans everywhere; Source Serif 4 only for large public headlines.
  Loaded with `next/font/google` (no new dependency). Geist is removed.
- Shared components in `src/components/ui`.
- Signature case route built from the real status list.

## 7. Verification after the build

- `frontend`: `npm test`, `npm run lint` and `npm run build` pass (33 routes).
- `backend`: `npm test` passes (34 tests). No backend files changed.
- Browser checks in `scripts/` pass. They were updated for the new pages:
  admin assignment now lives at `/dashboard/admin/cases`, status text is in
  sentence case ("In progress"), the client heading is "Client dashboard",
  and Sign out sits in the account menu.
- Every logged-in page was opened as a client, lawyer and admin at 375, 768,
  1024 and 1440 px wide: no horizontal scrolling and no browser errors.
- Flows clicked through in a browser: new case with inline errors, submit,
  request and withdraw a lawyer; lawyer conflict screening, accept and start
  work; admin assignment; old `#about` and `#requests` links redirect; the
  public and workspace menus close on Escape and after navigation; clients
  are sent away from the lawyer area.
