# IncidentDesk – Backend Architecture & Design

> **Stack:** Node.js, Express.js (JavaScript ES Modules), MongoDB Atlas, Mongoose
> **Architecture Style:** Modular, layered Express REST API (JavaScript-only MERN stack)
> **Scope Status:** Database foundation, models, lifecycle, readiness checks, and centralised error handling implemented in **Milestone 2 (M2)**. Authentication (M3) and Incident/User/Dashboard APIs (M4) are specified below as frozen backend contracts.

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

### 4.1 Future Data Integrity & Business Rules (M3/M4)

Because MongoDB ObjectId references do not enforce foreign-key constraints at the database level, the following integrity rules must be enforced in the service and middleware layers during Milestones 3 and 4 (not implemented in M2):

1. **`createdBy` integrity:** `createdBy` must identify an existing authenticated user derived from the verified JWT session (`req.user`), never blindly trusted from an unvalidated request body.
2. **`assignedTo` integrity:** When `assignedTo` is provided on incident creation or update, the service layer must verify that the referenced user exists in the `users` collection before persisting.
3. **Update authorisation:** Only authorised authenticated users may perform permitted incident updates, enforced consistently by authentication middleware and incident service rules.
4. **`resolvedAt` lifecycle consistency:** `resolvedAt` must correspond to the `Resolved` status (populated automatically when transitioning to `Resolved` and cleared if reopened to `Open` or `Investigating`).
5. **`closedAt` lifecycle consistency:** `closedAt` must correspond to the `Closed` status (populated automatically when transitioning to `Closed` and kept consistent with lifecycle transitions).
6. **User deletion policy:** Because `incidents.createdBy` and `incidents.assignedTo` reference `users._id`, an explicit user deletion policy (such as disallowing hard deletion of referenced users, soft deactivation, or reassignment/anonymization) must be decided before implementing any user-deletion capability.

---

## 5. Database Indexes

Indexes are designed to support expected query patterns while avoiding redundant single-field prefix indexes.

### `users` Collection

| Index          | Options            | Purpose                                             |
| -------------- | ------------------ | --------------------------------------------------- |
| `{ email: 1 }` | `{ unique: true }` | Enforces unique emails and accelerates login lookup |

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

## 6. Authentication Design (Planned for M3)

Milestone 3 will introduce stateless JWT authentication without unnecessary role hierarchies or refresh-token tables:

- **Endpoints:**
  - `POST /api/auth/register` — Validate input (`express-validator`), reject duplicate emails (HTTP 409), hash password with `bcryptjs`, persist `User` (`passwordHash`), return user profile and signed JWT.
  - `POST /api/auth/login` — Look up user by lowercase email with `.select('+passwordHash')`, verify password via `bcryptjs.compare`, return user profile and signed JWT.
  - `GET /api/auth/me` — Protected endpoint returning the currently authenticated user profile.
- **Middleware (`server/src/middleware/authenticate.js`):** Extracts `Authorization: Bearer <token>`, verifies signature with `JWT_SECRET`, attaches authenticated user metadata to `req.user`, and rejects invalid/missing tokens with HTTP 401.
- **Rate Limiting:** Apply `express-rate-limit` to authentication routes to mitigate brute-force attempts.

---

## 7. Incident, User & Dashboard API Design (Planned for M4)

All endpoints below will require valid JWT authentication once M3 is complete.

### Health APIs (Implemented in M1–M2)

| Method | Endpoint            | Purpose                                                        |
| ------ | ------------------- | -------------------------------------------------------------- |
| `GET`  | `/api/health`       | Server liveness check (`200 OK`)                               |
| `GET`  | `/api/health/ready` | MongoDB readiness check (`200 OK` connected / `503` not ready) |

### Incident APIs (M4)

| Method   | Endpoint             | Purpose                                                                                                                                                                                    |
| -------- | -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `POST`   | `/api/incidents`     | Create a new incident (`createdBy` populated from `req.user`)                                                                                                                              |
| `GET`    | `/api/incidents`     | List incidents with search (`title`, `description`, `affectedService`), filters (`status`, `severity`, `environment`, `assignedTo`, date range), pagination (`page`, `limit`), and sorting |
| `GET`    | `/api/incidents/:id` | Retrieve single incident details with populated `createdBy` and `assignedTo`                                                                                                               |
| `PATCH`  | `/api/incidents/:id` | Update details, assignment, severity, lifecycle status, resolution notes, and manage `resolvedAt`/`closedAt` timestamps                                                                    |
| `DELETE` | `/api/incidents/:id` | Delete an incident by validated ObjectId                                                                                                                                                   |

### User & Dashboard APIs (M4)

| Method | Endpoint                 | Purpose                                                                                                                                |
| ------ | ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------- |
| `GET`  | `/api/users/assignees`   | Retrieve registered users (`_id`, `name`, `email`) for incident assignment                                                             |
| `GET`  | `/api/dashboard/summary` | Compute live counts (`total`, `open`, `investigating`, `critical`, `resolved`, `closed`) directly from MongoDB records via aggregation |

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
- **Password Protection:** `User.passwordHash` uses `select: false` and is stripped from serialized JSON responses; M3 will enforce `bcryptjs` hashing.
- **Safe Error Responses (`server/src/middleware/errorHandler.js` & `server/src/utils/AppError.js`):**
  - `AppError` validates HTTP status codes as integers in `400`–`599` and marks only `4xx` errors as operational client errors (`isOperational = statusCode < 500`).
  - Maps Mongoose `ValidationError` (`400`), MongoDB duplicate key `11000` (`409`), Mongoose `CastError` (`400`), malformed JSON syntax errors (`400`), and database connection errors (`503`) to consistent JSON responses.
  - In `production`, all `5xx` errors (including any `5xx` `AppError`) return a generic `'Internal Server Error'` message, non-operational `4xx` errors return a generic client error message, and sensitive `details` and stack traces are never exposed. Detailed diagnostics remain available in `development`.
- **Upcoming Controls (M3–M4):** JWT verification middleware, `express-validator` input/ObjectId validation, and `express-rate-limit` throttling.

---

## 10. Database Configuration & Server Lifecycle

- **Environment Validation (`server/src/config/env.js`):** `validateEnv()` validates `PORT`, `NODE_ENV`, `CLIENT_URL`, and `MONGODB_URI` before any network connection is attempted.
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
