# Milestone 6 – Full-Stack Integration & Password Recovery

This document records the complete frontend-to-backend integration, JWT session management, **Forgot Password** and **Reset Password** security architecture, SMTP email delivery setup, rate limiting, and verification details implemented in **Milestone 6 (M6)** of **IncidentDesk – Cloud Incident Management System**.

---

## 1. Authentication Integration & Token Storage Strategy

All authentication routes in the React client are connected to the live Express + MongoDB Atlas API through [`client/src/services/api.js`](../client/src/services/api.js), [`client/src/services/authService.js`](../client/src/services/authService.js), and [`client/src/context/AuthContext.jsx`](../client/src/context/AuthContext.jsx):

- **Registration (`POST /api/auth/register`):** Validates name (2–80 chars), email, password (min 8 chars, max 72 UTF-8 bytes), and confirm password; stores the returned Bearer JWT and navigates to `/dashboard`.
- **Login (`POST /api/auth/login`):** Authenticates credentials, stores the returned Bearer JWT, optionally saves only the email address in `localStorage` (`incidentdesk_remembered_email`) when "Remember email on this device" is checked (never storing passwords or tokens there), and navigates to the originally requested protected route or `/dashboard`.
- **Session Hydration (`GET /api/auth/me`):** On page load/refresh, `AuthProvider` validates any stored JWT against `/api/auth/me` before rendering protected routes. Invalid, expired, or revoked (`tokenVersion` mismatch) tokens are cleared automatically.
- **Self-Service Profile Management (`PATCH /api/auth/me`):** Authenticated users can view their full name and email in the Header profile menu and update their own display name (`2–80` characters) via the Edit Profile modal. The backend strictly enforces an allowed-fields guard permitting only `name` and rejects protected fields (`email`, `password`, `passwordHash`, `tokenVersion`, `_id`) with HTTP `400`.
- **Responsive Mobile/Tablet Auth Landing (`< 1024px`):** Desktop (`>= 1024px`) retains the split two-column layout; tablet and mobile viewports initially display the IncidentDesk promotional landing panel with a `Sign In` / `Create Account` button that smoothly reveals the auth card on demand.
- **Route Protection (`client/src/routes/RouteGuards.jsx`):**
  - `ProtectedRoute` guards `/dashboard`, `/incidents`, `/incidents/new`, `/incidents/:id`, and `/incidents/:id/edit`, redirecting unauthenticated visitors to `/login`.
  - `PublicOnlyRoute` guards `/login`, `/register`, and `/forgot-password`, redirecting already-authenticated users to `/dashboard`.
  - `/reset-password` remains accessible directly from email links regardless of prior session state and clears any active session upon successful password reset.
- **Axios Interceptors (`client/src/services/api.js`):** Automatically attaches `Authorization: Bearer <token>`, normalizes server validation/HTTP errors (`400`, `401`, `403`, `404`, `409`, `429`, `500`, `503`, and network failures) into user-friendly `ApiError` objects without exposing stack traces, and notifies `AuthContext` on mid-session `401` responses to clear stale sessions.

### Token Storage Trade-offs

Because M3 uses stateless 1-hour Bearer JWTs without refresh tokens or cookie sessions, M6 stores the access token in **`window.sessionStorage`** (`incidentdesk_access_token`):

- **Advantages:** Survives page refreshes within the active browser tab, automatically clears when the browser tab/session closes, and keeps tokens out of long-lived `localStorage`.
- **Trade-offs:** Any JavaScript-accessible Web Storage (`sessionStorage` or `localStorage`) is readable if an XSS vulnerability ever occurred. This risk is mitigated by React output escaping, Helmet security headers, short 1-hour token lifetimes, and server-side `tokenVersion` revocation upon password reset. A future post-MVP hardening phase could migrate to `HttpOnly; Secure; SameSite` cookies with CSRF protection.

---

## 2. Forgot Password & Reset Password Architecture

### Frontend Routes

- **`/login`** (`LoginPage.jsx`): Includes a `Forgot password?` link next to the password input and displays a confirmation banner when redirected after a successful password reset.
- **`/forgot-password`** (`ForgotPasswordPage.jsx`): Uses the existing `AuthLayout` and design tokens. Submits `POST /api/auth/forgot-password` and always presents the generic non-enumerating confirmation message (`"If an account exists for this email address, password reset instructions will be sent."`).
- **`/reset-password`** (`ResetPasswordPage.jsx`):
  - Reads `?token=...` into React component state once on mount and immediately removes the query parameter from the browser address bar using `window.history.replaceState({}, document.title, window.location.pathname)`.
  - Never logs the token and never stores it in `localStorage` or `sessionStorage`.
  - Renders dedicated UI states for missing/invalid tokens, expired tokens, validation errors (min 8 chars, max 72 UTF-8 bytes, confirm password match), and rate-limit/network errors.
  - Calls `POST /api/auth/reset-password`, clears any existing client auth token without auto-creating a session, and navigates to `/login` so the user signs in with their new password.

### Backend APIs & Security Controls

#### `POST /api/auth/forgot-password`

- **Rate limit:** `5` requests / `15 minutes` / IP (`MemoryStore`).
- **Behavior:**
  1. Validates and normalizes `email`.
  2. Looks up the user in the existing `users` collection and generates 32 cryptographically random bytes (`crypto.randomBytes(32).toString('hex')` — 64 hex chars) + SHA-256 digest.
  3. If found, stores only `passwordResetTokenHash` and `passwordResetExpiresAt` (`now + 15 minutes`) on the `User` document, immediately overwriting/invalidating any previously issued reset token.
  4. Constructs the reset link strictly from the configured `CLIENT_URL` environment variable (never trusting a request `Host` header).
  5. Delivers a branded HTML + plain-text email (`Reset your IncidentDesk password`) via `server/src/services/mailService.js`.
  6. If mail delivery fails, clears the generated reset token hash/expiry immediately, logs only a sanitized operational error label (never tokens, URLs, emails, or credentials), and still returns the identical HTTP `200` generic message so account existence is never disclosed.
  7. Applies a bounded minimum response-time floor (`300ms` + random jitter outside test mode) to reduce response-timing variance between existing and non-existing accounts. _(Residual limitation: if an external SMTP relay exceeds the 300ms floor, tail-latency variance may still be measurable without an external background mail queue; rate limiting remains the primary defense against repeated probing.)_
  8. Never stores raw reset tokens and never returns raw reset tokens in API responses.

#### `POST /api/auth/reset-password`

- **Rate limit:** `10` attempts / `15 minutes` / IP (`MemoryStore`).
- **Behavior:**
  1. Validates `token` and `newPassword` using the shared M3 password policy (min `8` characters, max `72` UTF-8 bytes).
  2. Verifies 64-character hex token format, computes its SHA-256 digest, and hashes `newPassword` using the existing `bcryptjs` (`12` salt rounds) configuration.
  3. Executes a single atomic conditional `User.findOneAndUpdate({ passwordResetTokenHash: tokenHash, passwordResetExpiresAt: { $gt: now } }, { $set: { passwordHash, passwordResetTokenHash: null, passwordResetExpiresAt: null }, $inc: { tokenVersion: 1 } })` so concurrent requests using the same token cannot both succeed.
  4. If no active unexpired token matched, atomically clears any expired matching token (`HTTP 400` expired-link error) or rejects invalid/already-used tokens (`HTTP 400`).
  5. Returns HTTP `200` without auto-issuing a JWT.

---

## 3. User Schema & Backward-Compatible JWT Session Invalidation

Extended the existing `users` collection (`server/src/models/User.js`) without adding any extra database collection:

| Field                    | Type     | Default | Security / Indexing                                            |
| ------------------------ | -------- | ------- | -------------------------------------------------------------- |
| `passwordResetTokenHash` | `String` | `null`  | `select: false`, stripped in `toJSON`/`toObject`, sparse index |
| `passwordResetExpiresAt` | `Date`   | `null`  | `select: false`, stripped in `toJSON`/`toObject`               |
| `tokenVersion`           | `Number` | `0`     | `min: 0`, never exposed in `formatUser()` or `/api/auth/me`    |

- `generateToken(userId, tokenVersion = 0)` embeds `tokenVersion` inside newly signed `HS256` JWTs.
- `authenticate` (`server/src/middleware/authenticate.js`) treats legacy JWTs without a `tokenVersion` claim as version `0`, and treats existing MongoDB `User` documents without a `tokenVersion` field as `0`, preserving full backward compatibility with existing accounts.
- When a user resets their password, `tokenVersion` increments (`0 -> 1`, etc.), immediately rejecting all previously issued JWTs with `HTTP 401`.

---

## 4. Email Delivery & SMTP Configuration

Implemented in [`server/src/services/mailService.js`](../server/src/services/mailService.js) using `nodemailer`:

- **Environment variables (optional at boot; validated strictly when any SMTP variable is set in `server/src/config/env.js`):**
  - `SMTP_HOST` — SMTP server hostname
  - `SMTP_PORT` — SMTP port (`1–65535`, default `587`)
  - `SMTP_SECURE` — `true` (port `465` implicit TLS) or `false` (`STARTTLS`)
  - `SMTP_USER` / `SMTP_PASS` — SMTP authentication credentials (must be provided together; never logged or committed)
  - `MAIL_FROM` — Sender address (e.g., `IncidentDesk <no-reply@yourdomain.com>`)
  - `CLIENT_URL` — Configured frontend origin used to build reset links
- **Local & Automated Testing Status:**
  - Automated tests inject a mock mail transport (`setMailTransport`) and verify email headers, HTML/text content, `CLIENT_URL` link construction, single-use token lifecycle, and mail-failure rollback without sending real emails.
  - **Current local environment status:** SMTP variables (`SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM`) are **not yet configured in local `server/.env`**, so live external SMTP inbox delivery has **not** been verified yet and requires valid SMTP credentials in local/deployment environments.

---

## 5. Incident, Assignee & Dashboard API Integration

All M5 local preview artifacts (`M5 Preview · Sample Data` pill, `Preview Member` switcher, `PreviewWorkspaceContext`, `Preview Empty State` toggle, and local mock mutations) have been removed from the production UI (`mockData.js` is retained solely as test fixtures for Vitest):

- **Dashboard (`DashboardPage.jsx`):** Fetches live `GET /api/dashboard/summary` (6 KPIs + Status Donut chart) and `GET /api/incidents?page=1&limit=100&sort=desc` (Severity BarChart + top 5 Recent Incidents), with skeleton loaders, Refresh action, empty workspace state, and error retry state.
- **Incidents List (`IncidentsPage.jsx`):** Connects live server-side search (250ms debounced), status, severity, environment, assignee (including `assignedTo=unassigned` support added cleanly to `incidentValidators.js` and `incidentService.js`), creator, sort, pagination, `GET /api/users/assignees`, and `DELETE /api/incidents/:id`.
- **Create Incident (`CreateIncidentPage.jsx`):** Loads real assignees from `GET /api/users/assignees` and posts strictly allowed M4 fields (`title`, `description`, `affectedService`, `environment`, `severity`, optional `assignedTo`) to `POST /api/incidents` — never submitting `createdBy`, `status`, `resolvedAt`, or `closedAt`.
- **Incident Details (`IncidentDetailsPage.jsx`):** Loads live `GET /api/incidents/:id` and connects atomic conditional `PATCH /api/incidents/:id/status` (`Open -> Investigating -> Resolved` with required resolution notes `-> Closed` enforcing strict `closedAt > resolvedAt`), `PATCH /api/incidents/:id` (reassign developer), and atomic conditional `DELETE /api/incidents/:id` (Open creator-only delete) with loading states and server-confirmed updates only.
- **Edit Incident (`EditIncidentPage.jsx`):** Enforces creator-only edit visibility and `Resolved`/`Closed` locks using authenticated `/api/auth/me` identity while relying on backend authorization enforcement on `PATCH /api/incidents/:id`.

---

## 6. Known Limitations & Deployment Requirements

1. **SMTP Credentials Required for Live Reset Emails:** Configure `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, and `MAIL_FROM` in `server/.env` (locally) and hosting environment variables (M8) to enable live password-reset email delivery.
2. **Process-Local Rate Limiters:** `register`, `login`, `forgot-password`, and `reset-password` rate limiters use `express-rate-limit`'s `MemoryStore` (suitable for single-instance deployment; does not share counters across horizontal replicas and resets on process restart). Express `trust proxy` configuration should be enabled when deploying behind a reverse proxy in M8.
3. **Stateless 1-Hour Access Tokens:** Normal logout clears the client token (`sessionStorage`); full server-side revocation occurs on password reset (`tokenVersion` increment) or token expiry (1 hour).
4. **Dashboard Severity Chart Window:** `GET /api/dashboard/summary` aggregates all workspace records for the 6 KPIs and Status Donut; the Severity BarChart reflects up to the latest 100 incidents returned by `GET /api/incidents?limit=100` (labeling the subtitle automatically if total incidents exceed 100).

---

## 7. Repeatable Demo Workspace Seeding & Password Rotation

For demonstration and evaluation environments, [`server/scripts/seedDemoWorkspace.js`](../server/scripts/seedDemoWorkspace.js) (`npm run seed:demo`) and [`server/scripts/rotateDemoPasswords.js`](../server/scripts/rotateDemoPasswords.js) (`npm run rotate:demo-passwords`) provide explicit, guarded operational utilities:

- Both scripts strictly reject `NODE_ENV=production`, require exact database name `incidentdesk_db`, and require explicit opt-in flags (`ALLOW_DEMO_SEED=true` for seeding; `ALLOW_DEMO_PASSWORD_ROTATION=true` for rotating demo credentials).
- Credentials files are validated against the exact intended 8-developer Latin-ASCII roster (`validateDeveloperRoster`) and kept exclusively in the private gitignored, ACL-restricted file `server/.demo-credentials.txt`. Zero plaintext passwords exist in source code, documentation, or Git.
- Seeding never drops collections, deletes records, or overwrites/rotates existing user accounts; password rotation stays strictly separate and atomically updates only the 8 intended demo accounts using `crypto.randomBytes(24)` passwords hashed with 12-round `bcryptjs` while incrementing `tokenVersion` to invalidate prior JWTs.
- Populates 8 fictional demonstration developer accounts and 32 M4-compliant incidents across all severities, environments, statuses, and lifecycle timestamps. Note: demonstration accounts do not have live email inboxes for password-reset email delivery.
