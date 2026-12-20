# IncidentDesk – Cloud Incident Management System

IncidentDesk is a lightweight, maintainable cloud incident management web application built with the JavaScript-only MERN stack (MongoDB, Express.js, React, and Node.js). It is designed to give software development teams a centralised workspace to report, track, assign, investigate, and resolve software incidents from creation through resolution.

---

## Project Overview

Modern engineering teams operate across multiple services, environments, and release cycles. When bugs, outages, or service degradations occur, incident details are often scattered across chat threads, emails, and ad-hoc spreadsheets. This fragmentation slows triage, hides severity priorities, and makes post-incident tracking unreliable.

IncidentDesk aims to solve this by providing a structured, role-ready web application with a clean REST API backend and a responsive React frontend where teams can log incidents, track lifecycle status, filter by priority or state, and coordinate resolution in one place.

---

## Problem Statement

Development teams need a centralised, structured platform to:

- Report software incidents consistently with clear descriptions and severity context.
- Track incident status across the full resolution lifecycle.
- Assign ownership so critical issues are not missed or duplicated.
- Review and resolve incidents with reliable persistence and authenticated access.

IncidentDesk is being built incrementally across structured engineering milestones to deliver this workflow on a clean, testable JavaScript codebase.

---

## Current Development Status

**Current Milestone:** Milestone 1 (M1) – Project Foundation (Completed).

To keep project status transparent, implemented capabilities and planned work are listed separately below.

### Implemented in M1

- React and Vite frontend workspace (`client/`)
- Express.js ES Modules backend workspace (`server/`)
- React Router DOM client-side routing (`/` and `*` 404 fallback)
- Centralised Axios API client (`client/src/services/api.js`)
- API health-check endpoint (`GET /api/health`)
- Express security, CORS, logging, and request-parsing middleware (`helmet`, `cors`, `morgan`, `express.json`, `express.urlencoded`)
- Centralised error-handling middleware and 404 route handler
- Frontend and backend testing foundations (Vitest, Supertest, React Testing Library, jsdom)
- Repository-wide ESLint and Prettier code quality setup

### Planned (Not Yet Implemented)

- MongoDB Atlas connection and Mongoose schemas/models (M2)
- User registration, login, password hashing, and JWT authentication (M3)
- Incident CRUD APIs and validation workflows (M4)
- Dashboard statistics and full incident management UI (M5)
- Search, filtering, and end-to-end API integration (M6)
- Incident detail views and resolution lifecycle management (M5–M6)
- Expanded automated QA and production deployment (M7–M8)

---

## Technology Stack

This repository strictly uses **JavaScript only** (no TypeScript). Dependencies required for upcoming security, database, and authentication milestones are pre-installed in workspace manifests, while only M1 foundational features are actively wired in code.

### Frontend

| Technology                    | Role                                       | M1 Status               |
| ----------------------------- | ------------------------------------------ | ----------------------- |
| React (`19.3.1`)              | Component-based UI library (JSX)           | Installed & implemented |
| JavaScript (ES Modules / JSX) | Primary application language               | Implemented             |
| Vite (`8.4.4`)                | Frontend dev server and production bundler | Installed & implemented |
| React Router DOM (`7.18.8`)   | Client-side routing                        | Installed & implemented |
| Axios (`1.22.0`)              | Centralised HTTP API client                | Installed & implemented |
| Bootstrap 5 (`5.3.9`)         | Responsive layout and UI styling           | Installed & implemented |
| Lucide React (`1.94.0`)       | SVG icon library                           | Installed & implemented |

### Backend

| Technology               | Role                            | M1 Status                                   |
| ------------------------ | ------------------------------- | ------------------------------------------- |
| Node.js (`v22.20.0` LTS) | JavaScript server runtime       | Installed & implemented                     |
| Express.js (`5.3.0`)     | REST API framework (ES Modules) | Installed & implemented                     |
| JavaScript (ES Modules)  | Backend application language    | Implemented                                 |
| MongoDB Atlas            | Managed cloud document database | Planned (not yet connected)                 |
| Mongoose (`9.13.6`)      | MongoDB ODM                     | Installed only (integration planned for M2) |
| dotenv (`17.4.2`)        | Environment variable loader     | Installed & implemented                     |
| Morgan (`1.12.1`)        | HTTP request logger             | Installed & implemented                     |

### Security

| Technology                             | Role                                          | M1 Status                                       |
| -------------------------------------- | --------------------------------------------- | ----------------------------------------------- |
| Helmet (`8.3.1`)                       | HTTP security headers middleware              | Installed & implemented                         |
| CORS (`2.8.6`)                         | Environment-driven cross-origin configuration | Installed & implemented                         |
| Express Rate Limit (`8.7.6`)           | API rate limiting                             | Installed only (route wiring planned for M2–M3) |
| Express Validator (`7.3.2`)            | Request payload validation                    | Installed only (route wiring planned for M2–M4) |
| JSON Web Tokens (`jsonwebtoken@9.0.3`) | Stateless authentication tokens               | Installed only (planned for M3)                 |
| bcryptjs (`3.0.3`)                     | Password hashing                              | Installed only (planned for M3)                 |

### Testing and Quality

| Technology                                  | Role                                                                               | M1 Status               |
| ------------------------------------------- | ---------------------------------------------------------------------------------- | ----------------------- |
| Vitest (`5.1.2`)                            | Frontend and backend test runner                                                   | Installed & implemented |
| Supertest (`7.3.2`)                         | Express HTTP integration testing                                                   | Installed & implemented |
| React Testing Library (`16.3.3`)            | React component testing (`jsdom`, `jest-dom`, `user-event`)                        | Installed & implemented |
| ESLint (`9.39.5`)                           | Static analysis (`@eslint/js`, `eslint-plugin-react`, `eslint-plugin-react-hooks`) | Installed & implemented |
| Prettier (`3.10.3`)                         | Code formatting                                                                    | Installed & implemented |
| Nodemon (`3.1.14`) & Concurrently (`9.2.5`) | Development auto-reload and parallel runners                                       | Installed & implemented |

---

## Project Architecture

IncidentDesk uses a **root npm workspaces** monorepo (`workspaces: ["client", "server"]`) with a single root `package-lock.json`. Shared tooling such as Vitest is deduplicated across workspaces while frontend and backend dependencies remain clearly scoped in their own `package.json` manifests.

- **Frontend (`client/`):** Responsible for rendering the React UI, managing client-side routes via React Router DOM, styling with Bootstrap 5 and Lucide React, and communicating with the backend through the centralised Axios instance configured via `VITE_API_URL`.
- **Backend (`server/`):** Responsible for exposing REST endpoints under `/api`, applying security and request middleware (`helmet`, `cors`, `morgan`, JSON parsing), and returning consistent JSON responses through dedicated controllers, routes, 404 handling, and centralised error-handling middleware. Future database models (`models/`), business logic (`services/`), and helpers (`utils/`) already have reserved directories.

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
│   │   │   └── env.js
│   │   ├── controllers/
│   │   │   └── healthController.js
│   │   ├── middleware/
│   │   │   ├── errorHandler.js
│   │   │   └── notFoundHandler.js
│   │   ├── models/
│   │   ├── routes/
│   │   │   ├── healthRoutes.js
│   │   │   └── index.js
│   │   ├── services/
│   │   ├── utils/
│   │   ├── app.js
│   │   └── server.js
│   ├── tests/
│   │   └── health.test.js
│   ├── .env.example
│   ├── package.json
│   └── vitest.config.js
├── docs/
│   └── CODEZERO_USAGE.md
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
    Server["Express.js Backend (Implemented in M1)"]
    DB[("MongoDB Atlas (Planned - Not Yet Connected)")]

    Client -->|"REST API (Axios)"| Server
    Server -.->|"Mongoose ODM (Planned for M2)"| DB
```

> **Note:** MongoDB Atlas is part of the target MERN architecture and is scheduled for Milestone 2 (M2). No database connection is active in Milestone 1.

---

## Features

### Implemented Features (M1)

- Organised npm workspace foundation for `client` and `server`
- Express REST server with Helmet, environment-based CORS, Morgan logging, and JSON body parsing
- Centralised `notFoundHandler` (404) and `errorHandler` middleware
- `GET /api/health` API health-check endpoint
- React + Vite foundation UI with Bootstrap 5 layout shell, Lucide icons, React Router DOM routes, and 404 page
- Centralised Axios client (`client/src/services/api.js`) with an interactive on-demand API health check on the home page
- Automated test runners for both frontend and backend, plus ESLint and Prettier verification

### Upcoming Features (M2–M8)

- MongoDB Atlas connection management and Mongoose data models
- User registration, login, hashed credentials (`bcryptjs`), and JWT-protected routes
- Full Incident CRUD APIs with input validation (`express-validator`) and rate limiting (`express-rate-limit`)
- Incident dashboard with status/severity summaries
- Search, multi-criteria filtering, and sorting
- Incident detail views, assignment tracking, and resolution workflows
- Expanded unit/integration test coverage and cloud deployment

---

## Installation and Setup Instructions

### Prerequisites

- **Node.js:** Supported LTS release (verified with `v22.20.0`)
- **npm:** `v10.x` or later (verified with `10.9.3`)
- **Git:** `v2.x` or later

> **Windows PowerShell Note:** If Windows PowerShell script execution policy restricts `npm.ps1`, run commands using `npm.cmd` (for example, `npm.cmd install`, `npm.cmd run dev`, `npm.cmd test`), or use Command Prompt / Git Bash.

### 1. Clone the Repository

```bash
git clone https://github.com/Atharvharde01/IncidentDesk.git
cd IncidentDesk
```

### 2. Install Dependencies

Run installation from the repository root so npm workspaces install and link both `client` and `server`:

```bash
npm install
```

On Windows PowerShell (if `npm.ps1` is blocked):

```powershell
npm.cmd install
```

### 3. Configure Environment Variables

Create local `.env` files by copying the provided `.env.example` templates. Do not commit real `.env` files.

- **Backend (`server/.env`):** copy `server/.env.example` to `server/.env`

  ```env
  PORT=5000
  NODE_ENV=development
  CLIENT_URL=http://localhost:5173
  MONGODB_URI=
  JWT_SECRET=
  ```

- **Frontend (`client/.env`):** copy `client/.env.example` to `client/.env`

  ```env
  VITE_API_URL=http://localhost:5000/api
  ```

  _(In M1, both workspaces also fall back to safe local defaults `PORT=5000`, `CLIENT_URL=http://localhost:5173`, and `VITE_API_URL=http://localhost:5000/api`. Leave `MONGODB_URI` and `JWT_SECRET` blank until M2 and M3.)_

### 4. Start Frontend and Backend Development Servers

Start both servers concurrently from the repository root:

```bash
npm run dev
```

Or start each workspace individually:

```bash
npm run dev:server   # Express API with Nodemon on http://localhost:5000
npm run dev:client   # Vite React dev server on http://localhost:5173
```

Windows PowerShell equivalents:

```powershell
npm.cmd run dev
npm.cmd run dev:server
npm.cmd run dev:client
```

### 5. Run Tests

Run both frontend and backend test suites:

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

Format files in place:

```bash
npm run format
```

Check formatting without modifying files:

```bash
npm run format:check
```

Windows PowerShell: `npm.cmd run format` and `npm.cmd run format:check`.

---

## API Documentation

### Health Check

Verifies that the Express API server is running and responsive.

- **Method & Path:** `GET /api/health`
- **Success Response:** `HTTP 200 OK`

```json
{
  "success": true,
  "message": "IncidentDesk API is running",
  "timestamp": "2026-12-20T19:53:37.772Z"
}
```

- **Unknown Route Response:** `HTTP 404 Not Found`

```json
{
  "success": false,
  "message": "Route not found: GET /api/unknown-route"
}
```

---

## Testing

IncidentDesk uses **Vitest** across both workspaces so tests run consistently with a unified root command (`npm test`).

- **Frontend (`client/`):** Configured in `client/vite.config.js` with `jsdom`, `@testing-library/react`, `@testing-library/jest-dom`, and `@testing-library/user-event` (`client/src/test/setup.js`).
- **Backend (`server/`):** Configured in `server/vitest.config.js` with Node environment and `supertest` against the exported Express `app` instance (`server/tests/health.test.js`).

### Actual M1 Test Results

- **Frontend (`client/src/App.test.jsx`):** 1 passed (1 total) — verifies that `App` renders the IncidentDesk home page heading and API health check trigger.
- **Backend (`server/tests/health.test.js`):** 2 passed (2 total) — verifies `GET /api/health` returns HTTP 200 with `success: true`, expected message, and valid ISO timestamp, and verifies unknown `/api/*` routes return HTTP 404.

---

## CodeZero Integration

CodeZero (VS Code Extension using GitHub Copilot / `Code-Zero` agent in read-only `Ask First` mode) was used during **Activity 1 – Architecture Understanding** to inspect the completed M1 foundation before planning Milestone 2.

Its role in Activity 1 covered:

- **Repository understanding:** Mapping the npm workspace structure, frontend routing/services, and Express middleware pipeline.
- **Dependency analysis:** Reviewing installed production and development dependencies across root, `client`, and `server`.
- **Architecture review:** Identifying architectural strengths alongside missing foundations required before connecting MongoDB.
- **Development planning:** Outlining a recommended backend service structure and an M2 readiness checklist.

CodeZero was used strictly for read-only analysis during Activity 1; it did **not** generate or modify application code. Full activity records and independent file-level verification are maintained in [`docs/CODEZERO_USAGE.md`](docs/CODEZERO_USAGE.md).

---

## Development Roadmap

| Milestone | Scope                                           | Status    |
| --------- | ----------------------------------------------- | --------- |
| **M0**    | Architecture and planning                       | Completed |
| **M1**    | Project foundation                              | Completed |
| **M2**    | Backend and MongoDB                             | Upcoming  |
| **M3**    | Authentication                                  | Upcoming  |
| **M4**    | Incident management APIs                        | Upcoming  |
| **M5**    | Frontend development                            | Upcoming  |
| **M6**    | API integration and filtering                   | Upcoming  |
| **M7**    | Testing and quality assurance                   | Upcoming  |
| **M8**    | Deployment and documentation                    | Upcoming  |
| **M9**    | Assessment submission and interview preparation | Upcoming  |

---

## Security

- **Secrets Management:** Real `.env` files, database URIs, JWT secrets, and credentials must never be committed. `.gitignore` explicitly excludes `.env` and `.env.*` files across root, `client/`, and `server/`.
- **Environment Templates:** Only `server/.env.example` and `client/.env.example` (containing non-sensitive placeholders) are tracked in Git.
- **Transport & App Hardening:** Helmet security headers and environment-scoped CORS (`CLIENT_URL`) are active in M1.
- **Upcoming Security Controls:** Password hashing (`bcryptjs`), JWT authentication, route-level input validation (`express-validator`), rate limiting (`express-rate-limit`), and MongoDB Atlas security configuration will be implemented in M2–M4.

---

## Future Improvements

- Role-based access control (e.g., reporter, responder, admin permissions)
- Incident activity audit timeline and comment history
- Real-time incident status notifications
- Exportable incident reports and SLA tracking metrics
- Automated CI checks (lint, format, test, and build) on pull requests
