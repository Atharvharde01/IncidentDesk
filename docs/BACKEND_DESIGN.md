# IncidentDesk – Backend Architecture & Design

> **Stack:** Node.js, Express.js (JavaScript ES Modules), MongoDB Atlas, Mongoose
> **Architecture Style:** Modular, layered Express REST API (JavaScript-only MERN stack)
> **Scope Status:** Database foundation, models, lifecycle, readiness checks, and centralised error handling implemented in **Milestone 2 (M2)**. Authentication & Security implemented in **Milestone 3 (M3)**. Incident Management, Assignees, and Dashboard APIs implemented in **Milestone 4 (M4)**.

---

## 1. Application Purpose

**IncidentDesk** is a Cloud Incident Management System built for software development and operations teams to report, track, assign, investigate, and resolve software incidents in a single shared workspace.

IncidentDesk is **not** an automated server-monitoring or telemetry agent; it does not auto-detect server failures. Users report incidents manually and track them end-to-end through resolution and closure, backed by MongoDB Atlas for reliable persistence.

---

## 2. Incident Definition

An **incident** is an unexpected event or defect that interrupts or degrades the performance of an application or service (for example, a Payment API returning HTTP 500 errors, elevated database latency, slow authentication responses, or minor UI bugs).

Every incident follows a four-stage lifecycle:

```text
Open  -->  Investigating  -->  Resolved  -->  Closed
```

| Status          | Meaning                                                                           |
| --------------- | --------------------------------------------------------------------------------- |
| `Open`          | Incident has been reported and is awaiting triage/investigation                   |
| `Investigating` | An assigned developer is actively diagnosing the issue                            |
| `Resolved`      | A fix has been applied and resolution notes recorded (`resolvedAt` set)           |
| `Closed`        | Resolution has been verified and the incident is formally closed (`closedAt` set) |

---

## 3. Data Model – Two Core Collections

IncidentDesk operates as a single shared workspace for all registered users. The database (`incidentdesk_db`) deliberately contains **exactly two collections**: `users` and `incidents`. Collections such as organisations, teams, notifications, refresh tokens, comments, and activity logs are intentionally excluded from the MVP.

### 3.1 User Model (`server/src/models/User.js`)

- **Collection:** `users`
- **Timestamps:** Enabled (`createdAt`, `updatedAt`)

| Field          | Type       | Constraints                                                  | Purpose                                 |
| -------------- | ---------- | ------------------------------------------------------------ | --------------------------------------- |
| `_id`          | `ObjectId` | Primary key (auto-generated)                                 | Unique user identifier                  |
| `name`         | `String`   | Required, trimmed, max 80 chars                              | Display name                            |
| `email`        | `String`   | Required, unique, lowercase, trimmed, email format regex     | Login and identity identifier           |
| `passwordHash` | `String`   | Required, `select: false`, stripped in `toJSON` / `toObject` | Bcrypt password hash (never plain text) |
| `createdAt`    | `Date`     | Automatic (`timestamps: true`)                               | Registration timestamp                  |
| `updatedAt`    | `Date`     | Automatic (`timestamps: true`)                               | Last profile update                     |

### 3.2 Incident Model (`server/src/models/Incident.js`)

- **Collection:** `incidents`
- **Timestamps:** Enabled (`createdAt`, `updatedAt`)

| Field             | Type            | Constraints / Defaults                                          | Purpose                                |
| ----------------- | --------------- | --------------------------------------------------------------- | -------------------------------------- |
| `_id`             | `ObjectId`      | Primary key (auto-generated)                                    | Unique incident identifier             |
| `title`           | `String`        | Required, trimmed, max 120 chars                                | Short incident summary                 |
| `description`     | `String`        | Required, trimmed                                               | Detailed problem description           |
| `affectedService` | `String`        | Required, trimmed, max 100 chars                                | Impacted application or service        |
| `environment`     | `String` (Enum) | `Development`, `Staging`, `Production` (default: `Production`)  | Affected deployment environment        |
| `severity`        | `String` (Enum) | `Low`, `Medium`, `High`, `Critical` (default: `Medium`)         | Impact severity                        |
| `status`          | `String` (Enum) | `Open`, `Investigating`, `Resolved`, `Closed` (default: `Open`) | Lifecycle stage                        |
| `assignedTo`      | `ObjectId`      | Ref `User`, optional (default: `null`)                          | Assigned developer                     |
| `createdBy`       | `ObjectId`      | Ref `User`, required                                            | Reporting user                         |
| `resolutionNotes` | `String`        | Trimmed, optional (default: `""`)                               | Explanation of how the issue was fixed |
| `resolvedAt`      | `Date`          | Optional (default: `null`)                                      | Timestamp when marked `Resolved`       |
| `closedAt`        | `Date`          | Optional (default: `null`)                                      | Timestamp when marked `Closed`         |
| `createdAt`       | `Date`          | Automatic (`timestamps: true`)                                  | Creation timestamp                     |
| `updatedAt`       | `Date`          | Automatic (`timestamps: true`)                                  | Last update timestamp                  |

---

## 4. Relationships

```text
               users
                 |
         +-------+-------+
         |               |
     createdBy       assignedTo
     (required)      (optional)
         |               |
         +-------+-------+
                 |
                 v
             incidents
```

- **One-to-many (`User` -> `Incident` via `createdBy`):** Every incident references exactly one reporting user; one user may create many incidents.
- **One-to-many (`User` -> `Incident` via `assignedTo`):** An incident may optionally reference one assigned developer; one developer may be assigned many incidents.

### 4.1 Data Integrity & Business Rules (Enforced in M3/M4 Services)

Because MongoDB ObjectId references do not enforce foreign-key constraints at the database level, the following integrity rules are enforced in the service and middleware layers:

1. **`createdBy` integrity (Implemented M3–M4):** `createdBy` is derived exclusively from the verified JWT session (`req.user.id`); client-supplied `createdBy` is rejected by validators and ignored by `incidentService.js`.
2. **`assignedTo` integrity (Implemented M4):** When `assignedTo` is provided on incident creation or update, `incidentService.js` verifies via `User.exists({ _id })` that the referenced user exists in `users` before persisting.
3. **Update & delete authorisation (Implemented M4):** Only the creator may edit incident details (while `Open` or `Investigating`) or delete an incident (only while `Open`). Only the creator or currently assigned developer may update incident status.
4. **`resolvedAt` lifecycle consistency (Implemented M4):** `resolvedAt` is set exclusively by the server when transitioning `Investigating -> Resolved` with non-empty `resolutionNotes`, and preserved when transitioning `Resolved -> Closed`.
5. **`closedAt` lifecycle consistency (Implemented M4):** `closedAt` is set exclusively by the server when transitioning `Resolved -> Closed`; reopening `Closed` incidents is disallowed in the MVP.
6. **User deletion policy (Deferred — no user-deletion endpoint in MVP):** Because `incidents.createdBy` and `incidents.assignedTo` reference `users._id`, an explicit user deletion policy must be decided before introducing any user-deletion feature.

---

## 5. Database Indexes

Indexes are designed to support expected query patterns while avoiding redundant single-field prefix indexes.

### `users` Collection

| Index          | Options            | Purpose                                                                                                                                                                                       |
| -------------- | ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `{ email: 1 }` | `{ unique: true }` | Enforces unique emails and accelerates login lookup _(verified present as `email_1` on live Atlas `incidentdesk_db.users` via read-only check; built via Mongoose default `autoIndex: true`)_ |

### `incidents` Collection

| Index                                       | Purpose                                                                                                                       |
| ------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `{ status: 1, severity: 1, createdAt: -1 }` | Covers `status` filters, `status + severity` combined filters, dashboard status/severity breakdowns, and newest-first sorting |
| `{ severity: 1, createdAt: -1 }`            | Covers filtering by `severity` alone (e.g., `Critical` incidents) sorted newest-first                                         |
| `{ environment: 1, status: 1 }`             | Covers filtering by `environment` alone or `environment + status`                                                             |
| `{ assignedTo: 1, status: 1 }`              | Covers developer workload views filtered by assignee and optional status                                                      |
| `{ createdBy: 1, createdAt: -1 }`           | Covers incidents reported by a specific user sorted newest-first                                                              |
| `{ createdAt: -1 }`                         | Covers default unfiltered paginated listing and date-range queries                                                            |

> **Index Review Plan:** These initial indexes are designed for anticipated filter and sort patterns and will be reviewed against real API query plans and performance metrics after Milestones 4 and 6 once incident listing, search, filtering, and dashboard aggregation endpoints are active.

---

## 6. Authentication Design (Implemented in M3)

Milestone 3 implements stateless `HS256` JWT authentication against the existing `users` collection without refresh-token tables or role hierarchies (see [`docs/M3_AUTHENTICATION.md`](M3_AUTHENTICATION.md) for full details):

- **Endpoints (`/api/auth`):**
  - `POST /api/auth/register` — Rate limited (10 req/hour/IP), validates `name`, `email`, and `password` (`express-validator`, 8 chars min, 72 UTF-8 bytes max), hashes password with `bcryptjs` (12 rounds), handles duplicate emails and concurrent `E11000` conflicts with HTTP 409 (accepted low-severity enumeration trade-off documented in `docs/M3_AUTHENTICATION.md`), persists `User`, and returns `{ user, accessToken, tokenType: 'Bearer', expiresIn }`.
  - `POST /api/auth/login` — Rate limited (10 req/15 min/IP), enforces the same email and 8-char / 72-byte UTF-8 password validation policy as registration, looks up user by normalized lowercase email with `.select('+passwordHash')`, verifies password via `bcryptjs.compare` (with dummy hash comparison on unknown emails), returns identical generic HTTP 401 on invalid credentials, and returns `{ user, accessToken, tokenType: 'Bearer', expiresIn }` on success.
  - `GET /api/auth/me` — Protected by `authenticate` middleware; returns `{ success: true, data: { user: { id, name, email } } }` (returning HTTP `503` if MongoDB is unavailable rather than misclassifying DB outages as `401`).
- **Middleware (`server/src/middleware/authenticate.js`):** Extracts `Authorization: Bearer <token>`, enforces `HS256`, `iss`, `aud`, and `exp`, validates canonical 24-hex ObjectId `sub`, confirms the user still exists in MongoDB, attaches sanitized `req.user`, and returns HTTP 401 on authentication failure.
- **Token Utility (`server/src/utils/generateToken.js`):** Signs minimal-claim JWTs (`sub`, `iss`, `aud`, `iat`, `exp`) using `JWT_SECRET` (>= 32 chars validated at startup in `server/src/config/env.js`) and `JWT_EXPIRES_IN` (`1h` default; stateless non-revocable MVP tokens).
- **Rate Limiting & M8 Deployment Note:** Uses process-local `MemoryStore` (resets on restart, not shared across instances); Express `trust proxy` is intentionally deferred to M8 deployment configuration.

---

## 7. Incident, User & Dashboard API Design (Implemented in M4)

All endpoints below require valid JWT authentication (`authenticate` middleware). See [`docs/M4_INCIDENT_MANAGEMENT.md`](M4_INCIDENT_MANAGEMENT.md) for complete contracts and examples.

### Health APIs (Implemented in M1–M2)

| Method | Endpoint            | Purpose                                                        |
| ------ | ------------------- | -------------------------------------------------------------- |
| `GET`  | `/api/health`       | Server liveness check (`200 OK`)                               |
| `GET`  | `/api/health/ready` | MongoDB readiness check (`200 OK` connected / `503` not ready) |

### Incident APIs (Implemented in M4)

| Method   | Endpoint                    | Purpose                                                                                                                                                                                                                           |
| -------- | --------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST`   | `/api/incidents`            | Create a new incident (`createdBy` derived from `req.user.id`, initial status `Open`)                                                                                                                                             |
| `GET`    | `/api/incidents`            | List incidents with safe regex-escaped search (`title`, `description`, `affectedService`), filters (`status`, `severity`, `environment`, `assignedTo`, `createdBy`), pagination (`page`, `limit <= 100`), and `createdAt` sorting |
| `GET`    | `/api/incidents/:id`        | Retrieve single incident details with safely populated `createdBy` and `assignedTo` (`name`, `email`)                                                                                                                             |
| `PATCH`  | `/api/incidents/:id`        | Update incident details and assignment (creator only; blocked once `Resolved` or `Closed`; rejects protected/unexpected fields)                                                                                                   |
| `PATCH`  | `/api/incidents/:id/status` | Transition status (`Open -> Investigating -> Resolved -> Closed`) and record `resolutionNotes` (creator or assignee only; server-managed `resolvedAt` and `closedAt`)                                                             |
| `DELETE` | `/api/incidents/:id`        | Delete an `Open` incident (creator only)                                                                                                                                                                                          |

### User & Dashboard APIs (Implemented in M4)

| Method | Endpoint                 | Purpose                                                                                                                                                                                            |
| ------ | ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET`  | `/api/users/assignees`   | Retrieve up to 100 registered users (`id`, `name`, `email`) sorted alphabetically by `name` for incident assignment                                                                                |
| `GET`  | `/api/dashboard/summary` | Compute live workspace counts (`totalIncidents`, `openIncidents`, `investigatingIncidents`, `criticalIncidents`, `resolvedIncidents`, `closedIncidents`) via a single MongoDB `$group` aggregation |

---

## 8. Request Lifecycle

The backend separates HTTP routing, validation, business logic, and persistence into clear layers:

```text
React Frontend
      |
      v
Express Middleware (Helmet -> CORS -> Morgan -> JSON Parser)
      |
      v
Route Handler (/api/...)
      |
      v
Authentication & Request Validation (M3–M4)
      |
      v
Controller (HTTP input/output translation)
      |
      v
Service (Domain & business rules, M3–M4)
      |
      v
Mongoose Model (User / Incident)
      |
      v
MongoDB Atlas (incidentdesk_db)
      |
      v
JSON Response (or 404 / Centralised Error Handler)
```

---

## 9. Security Approach

- **HTTP Hardening:** `helmet` sets defensive headers; `cors` restricts cross-origin access to `CLIENT_URL`.
- **Credential Hygiene:** Secrets live strictly in ignored `.env` files (`server/.env`, `client/.env`). Validation and database connection logs never echo `MONGODB_URI` or passwords; driver error messages are sanitized to redact connection URIs.
- **Password & Token Security (Implemented in M3):** `User.passwordHash` uses `select: false`, is stripped from serialized JSON, and is hashed with `bcryptjs` (12 salt rounds, 72 UTF-8 byte cap). `HS256` JWTs include minimal registered claims (`sub`, `iss`, `aud`, `exp`), are verified by `authenticate.js` with live MongoDB user lookup, and are paired with `express-validator` input validation and `express-rate-limit` throttling on `/api/auth/register` and `/api/auth/login`.
- **Safe Error Responses (`server/src/middleware/errorHandler.js` & `server/src/utils/AppError.js`):**
  - `AppError` validates HTTP status codes as integers in `400`–`599` and marks only `4xx` errors as operational client errors (`isOperational = statusCode < 500`).
  - Maps Mongoose `ValidationError` (`400`), MongoDB duplicate key `11000` (`409`), Mongoose `CastError` (`400`), malformed JSON syntax errors (`400`), and database connection errors (`503`) to consistent JSON responses.
  - In `production`, all `5xx` errors (including any `5xx` `AppError`) return a generic `'Internal Server Error'` message, non-operational `4xx` errors return a generic client error message, and sensitive `details` and stack traces are never exposed. Detailed diagnostics remain available in `development`.
- **Incident API Security & Authorization (Implemented in M4):** Every `/api/incidents`, `/api/users`, and `/api/dashboard` route requires valid JWT authentication. Service-layer authorization enforces creator-only edits/deletions and creator-or-assignee status transitions. Strict allowlist guards block mass assignment and client timestamp manipulation; search queries are length-capped (`100` chars) and regex-escaped; populated user fields never include `passwordHash`.

---

## 10. Database Configuration & Server Lifecycle

- **Environment Validation (`server/src/config/env.js`):** `validateEnv()` validates `PORT`, `NODE_ENV`, `CLIENT_URL`, `MONGODB_URI`, `JWT_SECRET` (>= 32 chars), and `JWT_EXPIRES_IN` before any network connection is attempted.
- **Database Module (`server/src/config/database.js`):**
  - `connectDatabase()` connects via Mongoose `async/await`, guards against duplicate connections (`readyState === 1` or in-flight promise), registers connection listeners (`connected`, `error`, `disconnected`) once, and defaults `dbName` to `incidentdesk_db` when the URI omits a database path.
  - `disconnectDatabase()` idempotently closes the active Mongoose connection.
  - `getDatabaseReadiness()` inspects `mongoose.connection.readyState` for `GET /api/health/ready`.
- **Startup & Graceful Shutdown (`server/src/server.js`):**
  1. Load environment variables.
  2. Validate configuration (`validateEnv()`).
  3. Connect to MongoDB (`connectDatabase()`). If unavailable, log a safe error and exit with code `1` without binding the HTTP port.
  4. Start Express HTTP server (`app.listen()`). If the HTTP listener fails after MongoDB connects (for example, `EADDRINUSE`), `disconnectDatabase()` is executed to clean up the database connection before failing startup.
  5. On `SIGINT` or `SIGTERM`, deduplicate repeated signals, close the HTTP server first (stopping new traffic), and always attempt `disconnectDatabase()` inside `try/finally` even if HTTP close fails, bounded by a configurable shutdown timeout (`DEFAULT_SHUTDOWN_TIMEOUT_MS = 10000`, with `.unref()`) so shutdown cannot hang indefinitely.
- **Separation from `app.js`:** Database connection logic stays outside `server/src/app.js` so Express routes and middleware remain cleanly testable in isolation with Supertest.
