# IncidentDesk – Cloud Incident Management System

IncidentDesk is a lightweight, maintainable cloud incident management web application built with the JavaScript-only MERN stack (MongoDB, Express.js, React, and Node.js). It is designed to give software development teams a centralised workspace to report, track, assign, investigate, and resolve software incidents from creation through resolution.

---

## Project Overview

Modern engineering teams operate across multiple services, environments, and release cycles. When bugs, outages, or service degradations occur, incident details are often scattered across chat threads, emails, and ad-hoc spreadsheets. This fragmentation slows triage, hides severity priorities, and makes post-incident tracking unreliable.

IncidentDesk solves this by providing a structured web application with a layered Express REST API, MongoDB Atlas persistence, and a responsive React frontend where teams can log incidents, track lifecycle status (`Open` -> `Investigating` -> `Resolved` -> `Closed`), filter by severity or environment, and coordinate resolution in a single shared workspace. IncidentDesk is an incident management workflow tool rather than an automated server-monitoring agent.

---

## Problem Statement

Development teams need a centralised, structured platform to:

- Report software incidents consistently with clear descriptions, affected service, environment, and severity context.
- Track incident status across the full resolution lifecycle.
- Assign ownership so critical issues are not missed or duplicated.
- Review and resolve incidents with reliable MongoDB persistence and authenticated access.

IncidentDesk is being built incrementally across structured engineering milestones on a clean, testable JavaScript codebase.

---

## Current Development Status

**Current Milestone:** Milestone 4 (M4) – Incident Management APIs (Completed).

### Implemented in M1–M4

- React and Vite frontend workspace (`client/`) with React Router DOM, Bootstrap 5, Lucide React, and centralised Axios API client
- Express.js ES Modules backend workspace (`server/`) with Helmet, CORS, Morgan, JSON parsing, 404 handler, and centralised error handling
- Strict startup environment variable validation (`PORT`, `NODE_ENV`, `CLIENT_URL`, `MONGODB_URI`, `JWT_SECRET`, `JWT_EXPIRES_IN`) in `server/src/config/env.js`
- MongoDB Atlas connection lifecycle (`connectDatabase`, `disconnectDatabase`, `getDatabaseReadiness`) in `server/src/config/database.js` targeting `incidentdesk_db`
- Startup ordering (HTTP server starts only after MongoDB connects, cleaning up the DB connection if listener startup fails) and bounded graceful shutdown (`SIGINT`/`SIGTERM` stops HTTP traffic and always attempts MongoDB disconnection via `try/finally`)
- Approved Mongoose schemas and non-redundant indexes for the two core collections: `User` (`users`) and `Incident` (`incidents`)
- Liveness endpoint (`GET /api/health`) and live MongoDB readiness endpoint (`GET /api/health/ready`)
- Authentication APIs (`POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`) with `bcryptjs` (12 salt rounds, 72-byte UTF-8 cap), stateless `HS256` JWTs (`sub`, `iss`, `aud`, `exp`), `authenticate` middleware with MongoDB user verification, `express-validator` validation, and endpoint rate limiting (`10/hr` register, `10/15m` login)
- Incident Management, Assignee, and Dashboard APIs (`/api/incidents`, `/api/incidents/:id`, `/api/incidents/:id/status`, `/api/users/assignees`, `/api/dashboard/summary`) with service-layer authorization, strict `Open -> Investigating -> Resolved -> Closed` lifecycle enforcement, server-managed `resolvedAt`/`closedAt` timestamps, mass-assignment prevention, safe regex-escaped search, multi-criteria filtering, pagination, and single-pass MongoDB aggregation statistics
- Hardened Mongoose-aware centralised error handling (`ValidationError` 400, duplicate key `11000` 409, `CastError` 400, database connection errors 503, `AppError` status validation, and strict production masking of `5xx` errors, sensitive details, and stack traces)
- Isolated frontend and backend test suites (Vitest, Supertest, React Testing Library, jsdom), ESLint, and Prettier
- Architecture, database setup, authentication, and incident management documentation (`docs/BACKEND_DESIGN.md`, `docs/M2_DATABASE_SETUP.md`, `docs/M3_AUTHENTICATION.md`, `docs/M4_INCIDENT_MANAGEMENT.md`)

### Planned (Not Yet Implemented)

- Full React authentication UI, dashboard, incident creation/editing forms, and detail views (M5)
- Frontend API integration, UI search, multi-criteria filtering, and pagination (M6)
- Expanded QA test coverage and cloud deployment (M7–M8)

---

## Technology Stack

This repository strictly uses **JavaScript only** (no TypeScript).

### Frontend

| Technology                    | Role                                       | Status                       |
| ----------------------------- | ------------------------------------------ | ---------------------------- |
| React (`19.3.1`)              | Component-based UI library (JSX)           | Installed & implemented (M1) |
| JavaScript (ES Modules / JSX) | Primary application language               | Implemented                  |
| Vite (`8.4.4`)                | Frontend dev server and production bundler | Installed & implemented (M1) |
| React Router DOM (`7.18.8`)   | Client-side routing                        | Installed & implemented (M1) |
| Axios (`1.22.0`)              | Centralised HTTP API client                | Installed & implemented (M1) |
| Bootstrap 5 (`5.3.9`)         | Responsive layout and UI styling           | Installed & implemented (M1) |
| Lucide React (`1.94.0`)       | SVG icon library                           | Installed & implemented (M1) |

### Backend

| Technology               | Role                                                | Status                          |
| ------------------------ | --------------------------------------------------- | ------------------------------- |
| Node.js (`v22.20.0` LTS) | JavaScript server runtime                           | Installed & implemented (M1)    |
| Express.js (`5.3.0`)     | REST API framework (ES Modules)                     | Installed & implemented (M1)    |
| JavaScript (ES Modules)  | Backend application language                        | Implemented                     |
| MongoDB Atlas            | Managed cloud document database (`incidentdesk_db`) | Connected & verified (M2)       |
| Mongoose (`9.13.6`)      | MongoDB ODM, schemas, and indexes                   | Installed & implemented (M2)    |
| dotenv (`17.4.2`)        | Environment variable loader                         | Installed & implemented (M1–M2) |
| Morgan (`1.12.1`)        | HTTP request logger                                 | Installed & implemented (M1)    |

### Security

| Technology                             | Role                                          | Status                       |
| -------------------------------------- | --------------------------------------------- | ---------------------------- |
| Helmet (`8.3.1`)                       | HTTP security headers middleware              | Installed & implemented (M1) |
| CORS (`2.8.6`)                         | Environment-driven cross-origin configuration | Installed & implemented (M1) |
| Express Rate Limit (`8.7.6`)           | Endpoint rate limiting (register & login)     | Installed & implemented (M3) |
| Express Validator (`7.3.2`)            | Request payload validation                    | Installed & implemented (M3) |
| JSON Web Tokens (`jsonwebtoken@9.0.3`) | Stateless `HS256` access tokens               | Installed & implemented (M3) |
| bcryptjs (`3.0.3`)                     | Password hashing (12 salt rounds)             | Installed & implemented (M3) |

### Testing and Quality

| Technology                                  | Role                                                                               | Status                          |
| ------------------------------------------- | ---------------------------------------------------------------------------------- | ------------------------------- |
| Vitest (`5.1.2`)                            | Frontend and backend test runner                                                   | Installed & implemented (M1–M2) |
| Supertest (`7.3.2`)                         | Express HTTP integration testing                                                   | Installed & implemented (M1–M2) |
| React Testing Library (`16.3.3`)            | React component testing (`jsdom`, `jest-dom`, `user-event`)                        | Installed & implemented (M1)    |
| ESLint (`9.39.5`)                           | Static analysis (`@eslint/js`, `eslint-plugin-react`, `eslint-plugin-react-hooks`) | Installed & implemented (M1)    |
| Prettier (`3.10.3`)                         | Code formatting                                                                    | Installed & implemented (M1)    |
| Nodemon (`3.1.14`) & Concurrently (`9.2.5`) | Development auto-reload and parallel runners                                       | Installed & implemented (M1)    |

---

## Project Architecture

IncidentDesk uses a **root npm workspaces** monorepo (`workspaces: ["client", "server"]`) with a single root `package-lock.json`. Shared dependencies are hoisted into the root `node_modules`, and all installations run from the repository root (`npm ci` / `npm install`).

- **Frontend (`client/`):** Renders the React UI, manages client-side routes via React Router DOM, styles with Bootstrap 5 and Lucide React, and calls backend APIs through the centralised Axios client (`VITE_API_URL`).
- **Backend (`server/`):** Layered Express ES Modules architecture separating configuration (`config/`), Mongoose schemas (`models/`), route registration (`routes/`), HTTP controllers (`controllers/`), middleware (`middleware/`), operational utilities (`utils/`), and reserved layers for upcoming services (`services/`) and validators (`validators/`). See [`docs/BACKEND_DESIGN.md`](docs/BACKEND_DESIGN.md) for the complete architectural specification.

### Folder Structure

```text
IncidentDesk/
├── client/
│   ├── public/
│   │   └── favicon.svg
│   ├── src/
│   │   ├── assets/
│   │   ├── components/
│   │   │   ├── common/
│   │   │   │   └── StatusBadge.jsx
│   │   │   └── layout/
│   │   │       ├── MainLayout.jsx
│   │   │       └── Navbar.jsx
│   │   ├── context/
│   │   ├── hooks/
│   │   ├── pages/
│   │   │   ├── HomePage.jsx
│   │   │   └── NotFoundPage.jsx
│   │   ├── routes/
│   │   │   └── AppRoutes.jsx
│   │   ├── services/
│   │   │   ├── api.js
│   │   │   └── healthService.js
│   │   ├── styles/
│   │   │   └── main.css
│   │   ├── test/
│   │   │   └── setup.js
│   │   ├── App.jsx
│   │   ├── App.test.jsx
│   │   └── main.jsx
│   ├── .env.example
│   ├── index.html
│   ├── package.json
│   └── vite.config.js
├── server/
│   ├── src/
│   │   ├── config/
│   │   │   ├── database.js
│   │   │   └── env.js
│   │   ├── controllers/
│   │   │   ├── authController.js
│   │   │   ├── dashboardController.js
│   │   │   ├── healthController.js
│   │   │   ├── incidentController.js
│   │   │   └── userController.js
│   │   ├── middleware/
│   │   │   ├── authenticate.js
│   │   │   ├── errorHandler.js
│   │   │   ├── notFoundHandler.js
│   │   │   └── validateRequest.js
│   │   ├── models/
│   │   │   ├── Incident.js
│   │   │   └── User.js
│   │   ├── routes/
│   │   │   ├── authRoutes.js
│   │   │   ├── dashboardRoutes.js
│   │   │   ├── healthRoutes.js
│   │   │   ├── incidentRoutes.js
│   │   │   ├── index.js
│   │   │   └── userRoutes.js
│   │   ├── services/
│   │   │   ├── authService.js
│   │   │   ├── dashboardService.js
│   │   │   ├── incidentService.js
│   │   │   └── userService.js
│   │   ├── utils/
│   │   │   ├── AppError.js
│   │   │   └── generateToken.js
│   │   ├── validators/
│   │   │   ├── authValidators.js
│   │   │   └── incidentValidators.js
│   │   ├── app.js
│   │   └── server.js
│   ├── tests/
│   │   ├── auth.test.js
│   │   ├── database.test.js
│   │   ├── env.test.js
│   │   ├── errorHandler.test.js
│   │   ├── health.test.js
│   │   ├── incidents.test.js
│   │   ├── models.test.js
│   │   └── usersAndDashboard.test.js
│   ├── .env.example
│   ├── package.json
│   └── vitest.config.js
├── docs/
│   ├── BACKEND_DESIGN.md
│   ├── CODEZERO_USAGE.md
│   ├── M2_DATABASE_SETUP.md
│   ├── M3_AUTHENTICATION.md
│   └── M4_INCIDENT_MANAGEMENT.md
├── .gitignore
├── .prettierignore
├── .prettierrc
├── eslint.config.js
├── package.json
├── package-lock.json
└── README.md
```

---

## Architecture Diagram

```mermaid
flowchart TD
    Client["React + Vite Frontend (Implemented in M1)"]
    Server["Express.js Backend (Implemented in M1–M2)"]
    DB[("MongoDB Atlas - incidentdesk_db (Connected in M2)")]

    Client -->|"REST API (Axios)"| Server
    Server -->|"Mongoose ODM (users & incidents)"| DB
```

---

## Features

### Implemented Features (M1–M4)

- Organised npm workspace foundation for `client` and `server`
- Express REST server with Helmet, environment-based CORS, Morgan logging, and JSON body parsing
- Strict startup environment validation (`PORT`, `NODE_ENV`, `CLIENT_URL`, `MONGODB_URI`, `JWT_SECRET`, `JWT_EXPIRES_IN`)
- MongoDB Atlas connection lifecycle with duplicate-connection prevention, sanitized error logging, and graceful `SIGINT`/`SIGTERM` shutdown
- Mongoose `User` and `Incident` schemas with field constraints, enums, references, timestamps, and compound query indexes
- `GET /api/health` (liveness) and `GET /api/health/ready` (MongoDB readiness) endpoints
- Authentication & security system (`POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`) with `bcryptjs` (12 salt rounds), stateless `HS256` JWT access tokens, `authenticate` middleware, `express-validator` validation, and dedicated registration/login rate limiters
- Incident Management APIs (`POST/GET /api/incidents`, `GET/PATCH/DELETE /api/incidents/:id`, `PATCH /api/incidents/:id/status`) with ownership/assignment authorization, strict `Open -> Investigating -> Resolved -> Closed` status transitions, server-managed timestamps, mass-assignment prevention, safe search, multi-criteria filtering, and pagination
- Assignee lookup API (`GET /api/users/assignees`) and workspace dashboard summary API (`GET /api/dashboard/summary`)
- Mongoose-aware centralised error handling (`ValidationError`, duplicate key `11000`, `CastError`, connection errors, production 5xx masking) and 404 handler
- React + Vite foundation UI with Bootstrap 5 layout shell, Lucide icons, React Router DOM routes, and centralised Axios client
- Automated isolated test suites, ESLint, and Prettier verification

### Upcoming Features (M5–M8)

- React authentication screens, incident dashboard, creation/editing forms, and detail views (M5)
- End-to-end frontend API integration, UI search, multi-criteria filtering, and pagination (M6)
- Expanded unit/integration test coverage and cloud deployment (M7–M8)

---

## Installation and Setup Instructions

### Prerequisites

- **Node.js:** Supported LTS release (verified with `v22.20.0`)
- **npm:** `v10.x` or later (verified with `10.9.3`)
- **Git:** `v2.x` or later
- **MongoDB Atlas:** Cluster configured with a database user and IP allowlist (see [`docs/M2_DATABASE_SETUP.md`](docs/M2_DATABASE_SETUP.md))

> **Windows PowerShell Note:** If Windows PowerShell script execution policy restricts `npm.ps1`, run commands using `npm.cmd` (for example, `npm.cmd ci`, `npm.cmd run dev`, `npm.cmd test`), or use Command Prompt / Git Bash.

### 1. Clone the Repository

```bash
git clone https://github.com/Atharvharde01/IncidentDesk.git
cd IncidentDesk
```

### 2. Install Dependencies

Run installation from the repository root so npm workspaces install cleanly from `package-lock.json`:

```bash
npm ci
```

On Windows PowerShell (if `npm.ps1` is blocked):

```powershell
npm.cmd ci
```

### 3. Configure Environment Variables

Create local `.env` files by copying the provided `.env.example` templates. Do not commit real `.env` files.

- **Backend (`server/.env`):** copy `server/.env.example` to `server/.env` and replace placeholders with your Atlas credentials:

  ```env
  PORT=5000
  NODE_ENV=development
  CLIENT_URL=http://localhost:5173
  MONGODB_URI=mongodb+srv://<username>:<password>@<cluster-url>/incidentdesk_db?retryWrites=true&w=majority
  JWT_SECRET=<generate-at-least-32-char-random-secret>
  JWT_EXPIRES_IN=1h
  ```

- **Frontend (`client/.env`):** copy `client/.env.example` to `client/.env`:

  ```env
  VITE_API_URL=http://localhost:5000/api
  ```

  See [`docs/M2_DATABASE_SETUP.md`](docs/M2_DATABASE_SETUP.md) for full MongoDB Atlas setup and troubleshooting steps.

### 4. Start Frontend and Backend Development Servers

Start both servers concurrently from the repository root (backend connects to MongoDB before opening port `5000`):

```bash
npm run dev
```

Or start each workspace individually:

```bash
npm run dev:server   # Express API with Nodemon on http://localhost:5000
npm run dev:client   # Vite React dev server on http://localhost:5173
```

Windows PowerShell equivalents: `npm.cmd run dev`, `npm.cmd run dev:server`, `npm.cmd run dev:client`.

### 5. Run Tests

Run all frontend and backend test suites:

```bash
npm test
```

Run workspace tests individually:

```bash
npm run test:client
npm run test:server
```

Windows PowerShell: `npm.cmd test`, `npm.cmd run test:client`, `npm.cmd run test:server`.

### 6. Build the Frontend

Create a production bundle in `client/dist`:

```bash
npm run build
```

Windows PowerShell: `npm.cmd run build`.

### 7. Run ESLint

Check code quality across the repository:

```bash
npm run lint
```

Windows PowerShell: `npm.cmd run lint`.

### 8. Format Code with Prettier

Format files in place or verify formatting:

```bash
npm run format
npm run format:check
```

Windows PowerShell: `npm.cmd run format` and `npm.cmd run format:check`.

---

## API Documentation

### Server Liveness

- **Method & Path:** `GET /api/health`
- **Success Response:** `HTTP 200 OK`

```json
{
  "success": true,
  "message": "IncidentDesk API is running",
  "timestamp": "2026-12-21T13:15:00.000Z"
}
```

### Database Readiness

- **Method & Path:** `GET /api/health/ready`
- **Connected Response:** `HTTP 200 OK`

```json
{
  "success": true,
  "message": "Application and database are ready",
  "database": "connected"
}
```

- **Disconnected Response:** `HTTP 503 Service Unavailable`

```json
{
  "success": false,
  "message": "Database is not ready",
  "database": "disconnected"
}
```

### Authentication Endpoints (M3)

| Method | Endpoint             | Auth                        | Purpose                                                                    |
| ------ | -------------------- | --------------------------- | -------------------------------------------------------------------------- |
| `POST` | `/api/auth/register` | Public (10 req/hr/IP)       | Register a user, hash password (12 bcrypt rounds), and return a Bearer JWT |
| `POST` | `/api/auth/login`    | Public (10 req/15m/IP)      | Verify credentials and return a Bearer JWT                                 |
| `GET`  | `/api/auth/me`       | Required (`Bearer <token>`) | Retrieve the sanitized current user (`id`, `name`, `email`)                |

See [`docs/M3_AUTHENTICATION.md`](docs/M3_AUTHENTICATION.md) for complete request/response contracts and error codes.

### Incident, Assignee & Dashboard Endpoints (M4 — All Require Bearer JWT)

| Method   | Endpoint                    | Permission                            | Purpose                                                                        |
| -------- | --------------------------- | ------------------------------------- | ------------------------------------------------------------------------------ |
| `POST`   | `/api/incidents`            | Any authenticated user                | Create a new incident (`createdBy` derived from `req.user.id`, status `Open`)  |
| `GET`    | `/api/incidents`            | Any authenticated user                | List workspace incidents with filters, safe search, pagination, and sorting    |
| `GET`    | `/api/incidents/:id`        | Any authenticated user                | Retrieve single incident details with safely populated user refs               |
| `PATCH`  | `/api/incidents/:id`        | Creator only (`Open`/`Investigating`) | Update editable incident details and assignment                                |
| `PATCH`  | `/api/incidents/:id/status` | Creator or assigned developer         | Enforce `Open -> Investigating -> Resolved -> Closed` transitions & timestamps |
| `DELETE` | `/api/incidents/:id`        | Creator only (`Open` only)            | Delete an `Open` incident                                                      |
| `GET`    | `/api/users/assignees`      | Any authenticated user                | List registered users (`id`, `name`, `email`) sorted alphabetically            |
| `GET`    | `/api/dashboard/summary`    | Any authenticated user                | Compute workspace incident statistics via MongoDB aggregation                  |

See [`docs/M4_INCIDENT_MANAGEMENT.md`](docs/M4_INCIDENT_MANAGEMENT.md) for full schemas, query parameters, permission matrix, and request/response examples.

### Unknown Routes

- **Response:** `HTTP 404 Not Found`

```json
{
  "success": false,
  "message": "Route not found: GET /api/unknown-route"
}
```

---

## Testing

IncidentDesk uses **Vitest** across both workspaces so tests run consistently via `npm test`. All M2 database and model tests are isolated and mocked so automated runs never mutate or destroy MongoDB Atlas data.

- **Frontend (`client/`):** Configured in `client/vite.config.js` with `jsdom`, `@testing-library/react`, `@testing-library/jest-dom`, and `@testing-library/user-event` (`client/src/test/setup.js`).
- **Backend (`server/`):** Configured in `server/vitest.config.js` with Node environment and `supertest` against the exported Express `app` instance.

### Actual M4 Test Coverage

- **Frontend (`client/src/App.test.jsx`):** 1 passed — verifies `App` renders the IncidentDesk home page heading and API health check trigger.
- **Backend (`server/tests/`):** 102 passed across 8 isolated test files:
  - `incidents.test.js` (20 tests) — JWT protection across all 6 incident endpoints, create/validation/mass-assignment rejection, list/detail/filters/regex-escaped search/pagination/sorting/safe population, creator-only edit & Resolved/Closed edit lock, strict `Open -> Investigating -> Resolved -> Closed` transitions, required `resolutionNotes`, server-managed `resolvedAt`/`closedAt`, creator-or-assignee status permission, and creator-only `Open`-only deletion.
  - `usersAndDashboard.test.js` (5 tests) — authenticated assignee listing (alphabetical, `passwordHash` excluded) and dashboard summary aggregation (populated & empty DB).
  - `auth.test.js` (27 tests) — consistent 8-char / 72-byte UTF-8 registration and login password validation, email normalization, 12-round bcrypt hashing, duplicate and concurrent `E11000` conflict handling, login (`select('+passwordHash')` + identical generic 401), negative JWT verification, `GET /api/auth/me` database outage (`503`), and registration/login `429` rate limiting.
  - `env.test.js` (10 tests) — `PORT`, `NODE_ENV`, `CLIENT_URL`, `MONGODB_URI`, `JWT_SECRET` (>= 32 chars, never leaked), and `JWT_EXPIRES_IN` validation.
  - `database.test.js` (14 tests) — MongoDB connection handling, default `incidentdesk_db` selection, duplicate and concurrent connection deduplication, retry after failure, sanitized error redaction, disconnection, failed-connection startup abort, listener-failure DB cleanup, normal/failing/timed-out graceful shutdown, and multi-signal deduplication.
  - `models.test.js` (11 tests) — `User` and `Incident` schema constraints, defaults, `passwordHash` exclusion, unique email index, enum validation (`severity`, `status`, `environment`), required `createdBy`, optional `assignedTo`, and non-redundant compound indexes.
  - `health.test.js` (4 tests) — `GET /api/health`, `GET /api/health/ready` (`200` connected / `503` disconnected), and `404` routing.
  - `errorHandler.test.js` (11 tests) — `AppError` 400–599 status validation, Mongoose `ValidationError`, duplicate key `11000`, `CastError`, MongoDB connection errors, operational 4xx messages, production masking of 5xx/details/stacks, and development diagnostics.

---

## CodeZero Integration

CodeZero (VS Code Extension using GitHub Copilot / `Code-Zero` agent in read-only `Ask First` mode) has been used for three read-only review activities:

- **Activity 1 – Architecture Understanding (M1):** Analysed the M1 workspace architecture, dependencies, and testing setup to guide the M2 database design.
- **Activity 2 – Backend Development (M3):** Reviewed the M3 authentication architecture, registration/login flows, bcrypt hashing, JWT security, middleware, rate limiting, and tests; confirmed no authentication bypass and surfaced login 72-byte validation, negative JWT/DB-outage test gaps, and Atlas unique-index verification items that were independently resolved prior to M3 release.
- **Activity 3 – Database Integration (M2):** Reviewed the M2 MongoDB connection lifecycle, Mongoose schemas, indexes, health endpoints, error handling, and test coverage, surfacing production error-disclosure, graceful shutdown cleanup, and concurrency test gaps that were independently verified and resolved before closing M2.

CodeZero did not modify repository files or MongoDB data during any activity. Full records and independent verification are maintained in [`docs/CODEZERO_USAGE.md`](docs/CODEZERO_USAGE.md).

---

## Documentation Index

- [`docs/BACKEND_DESIGN.md`](docs/BACKEND_DESIGN.md) — Approved backend architecture, schemas, indexes, lifecycle, and API design
- [`docs/M2_DATABASE_SETUP.md`](docs/M2_DATABASE_SETUP.md) — MongoDB Atlas setup, environment variables, and troubleshooting guide
- [`docs/M3_AUTHENTICATION.md`](docs/M3_AUTHENTICATION.md) — Authentication architecture, JWT/bcrypt security details, rate limits, and API contracts
- [`docs/M4_INCIDENT_MANAGEMENT.md`](docs/M4_INCIDENT_MANAGEMENT.md) — Incident CRUD, authorization rules, lifecycle transitions, search/pagination, assignees, and dashboard contracts
- [`docs/CODEZERO_USAGE.md`](docs/CODEZERO_USAGE.md) — Genuine CodeZero usage log and verification record

---

## Development Roadmap

| Milestone | Scope                                           | Status    |
| --------- | ----------------------------------------------- | --------- |
| **M0**    | Architecture and planning                       | Completed |
| **M1**    | Project foundation                              | Completed |
| **M2**    | Backend architecture and MongoDB integration    | Completed |
| **M3**    | Authentication and security                     | Completed |
| **M4**    | Incident management APIs                        | Completed |
| **M5**    | Frontend development                            | Upcoming  |
| **M6**    | API integration, dashboard, and filtering       | Upcoming  |
| **M7**    | Testing and quality assurance                   | Upcoming  |
| **M8**    | Deployment and documentation                    | Upcoming  |
| **M9**    | Assessment submission and interview preparation | Upcoming  |

---

## Security

- **Secrets Management:** Real `.env` files, database URIs, JWT secrets, and credentials must never be committed. `.gitignore` excludes `.env` and `.env.*` across root, `client/`, and `server/`.
- **Safe Logging & Errors:** Environment validation and database connection helpers redact MongoDB URIs and never log `JWT_SECRET` or access tokens; production error responses suppress stack traces, sensitive details, and internal 500 error messages.
- **Authentication & Authorization Hardening:** Helmet security headers, environment-scoped CORS (`CLIENT_URL`), `bcryptjs` (12 salt rounds, consistent 8-char / 72-byte UTF-8 validation), `HS256` JWT verification with live MongoDB user lookup (`503` on DB outage), endpoint rate limiting (`10/hr` register, `10/15m` login), service-layer incident ownership/assignment authorization, strict mass-assignment guards, and regex-escaped search are active.
- **Accepted MVP Trade-offs & Deferred Deployment Hardening:** Registration returns `409` on existing emails for clear UX (mitigated by rate limiting; documented in [`docs/M3_AUTHENTICATION.md`](docs/M3_AUTHENTICATION.md)), stateless `1h` JWTs are non-revocable before expiry, and `express-rate-limit` uses process-local `MemoryStore` (resets on restart, single-instance scope). Express `trust proxy` configuration and multi-instance store options are deferred to M8 deployment.

---

## Future Improvements

- Role-based access control (e.g., reporter, responder, admin permissions)
- Incident activity audit timeline and comment history
- Real-time incident status notifications
- Exportable incident reports and SLA tracking metrics
- Automated CI checks (lint, format, test, and build) on pull requests
