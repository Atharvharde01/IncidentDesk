# IncidentDesk

**A cloud incident management workspace for software teams.**

IncidentDesk helps development teams report application and infrastructure incidents, assign ownership, prioritise severity, and track issues through investigation and resolution in one shared workspace.

[**Open the live application**](https://incident-desk-azure.vercel.app/) · [GitHub repository](https://github.com/Atharvharde01/IncidentDesk) · [Backend health](https://incidentdesk-eliz.onrender.com/api/health)

---

## Live demo

- **Frontend:** https://incident-desk-azure.vercel.app/
- **Backend API:** https://incidentdesk-eliz.onrender.com
- **Health endpoint:** https://incidentdesk-eliz.onrender.com/api/health
- **Readiness endpoint:** https://incidentdesk-eliz.onrender.com/api/health/ready

The deployed application is the interactive project demonstration. Users can register an account or sign in to explore the workspace.

## Application Screenshots

### 1. Login and Landing Page

![IncidentDesk Login and Landing Page](docs/assets/screenshots/01-login.webp)

### 2. Workspace Dashboard

![IncidentDesk Workspace Dashboard](docs/assets/screenshots/02-dashboard.webp)

### 3. Incident Management and Filtering

![IncidentDesk Incident Management and Filtering](docs/assets/screenshots/03-incidents-list.webp)

### 4. Incident Details and Lifecycle

![IncidentDesk Incident Details and Lifecycle](docs/assets/screenshots/04-incident-details.webp)

## Features

- **Authentication:** Registration, login, JWT-protected routes, logout, and session restoration.
- **Password recovery:** Forgot-password and reset-password flow using Resend email delivery, single-use expiring tokens, and session invalidation after a reset.
- **Incident management:** Create, view, update, assign, resolve, close, and delete incidents according to server-enforced permissions.
- **Incident lifecycle:** `Open → Investigating → Resolved → Closed`, with mandatory resolution notes and server-managed timestamps.
- **Search and filters:** Search incidents and filter by status, severity, environment, creator, and assignee; supports unassigned incidents, sorting, and pagination.
- **Dashboard:** Live incident metrics, severity and status charts, and recent incidents.
- **Profile management:** View and update your name and sign out.
- **Responsive interface:** Desktop, tablet, and mobile layouts.

## Technology stack

| Area | Technologies |
| --- | --- |
| Frontend | React, Vite, JavaScript (JSX), React Router, Axios, Bootstrap, custom CSS |
| UI and visualisation | Lucide React, Motion, Recharts, Sonner |
| Backend | Node.js, Express.js, JavaScript ES Modules |
| Database | MongoDB Atlas, Mongoose |
| Authentication and security | bcryptjs, JSON Web Tokens, Helmet, CORS, express-validator, express-rate-limit |
| Email | Resend HTTPS API |
| Testing and quality | Vitest, Supertest, React Testing Library, ESLint, Prettier |
| CI and hosting | GitHub Actions, Render, Vercel |

The project uses JavaScript and JSX; it does not use TypeScript.

## Architecture

The frontend and backend are independent applications in one Git repository. Each has its own `package.json`, lockfile, dependencies, and development commands.

```mermaid
flowchart LR
    U[Browser] --> V[React + Vite on Vercel]
    V -->|HTTPS / REST API| E[Express API on Render]
    E --> M[(MongoDB Atlas)]
    E --> R[Resend Email API]
```

```text
IncidentDesk/
├── client/                 # React + Vite frontend
├── server/                 # Express API, Mongoose models and tests
├── docs/                   # Architecture, milestone, screenshots and CodeZero records
├── .github/workflows/      # Independent client/server CI
└── .gitignore
```

### Main API routes

| Method | Route | Purpose |
| --- | --- | --- |
| `POST` | `/api/auth/register` | Register an account |
| `POST` | `/api/auth/login` | Sign in |
| `GET` | `/api/auth/me` | Get the current user |
| `PATCH` | `/api/auth/me` | Update the current user's name |
| `POST` | `/api/auth/forgot-password` | Request a password-reset email |
| `POST` | `/api/auth/reset-password` | Set a new password |
| `GET`, `POST` | `/api/incidents` | List and create incidents |
| `GET`, `PATCH`, `DELETE` | `/api/incidents/:id` | View, update, or delete an incident |
| `PATCH` | `/api/incidents/:id/status` | Advance the incident lifecycle |
| `GET` | `/api/users/assignees` | List assignable workspace users |
| `GET` | `/api/dashboard/summary` | Get dashboard metrics |
| `GET` | `/api/health` | Liveness check |
| `GET` | `/api/health/ready` | Application and database readiness |

Incident authorization and lifecycle rules are enforced in the backend, not only in the UI. The application uses a shared workspace; it does not implement team or role-management modules.

## Run locally

### Prerequisites

- Node.js 22 LTS or a compatible current LTS release
- npm
- MongoDB Atlas connection string (or a compatible MongoDB deployment)

### 1. Clone the repository

```bash
git clone https://github.com/Atharvharde01/IncidentDesk.git
cd IncidentDesk
```

### 2. Configure and start the backend

```bash
cd server
npm ci
```

Copy `server/.env.example` to `server/.env` and configure the values:

```env
PORT=5000
NODE_ENV=development
CLIENT_URL=http://localhost:5173
MONGODB_URI=<your-mongodb-connection-string>
JWT_SECRET=<a-random-secret-of-at-least-32-characters>
JWT_EXPIRES_IN=1h
RESEND_API_KEY=<your-resend-api-key>
MAIL_FROM="IncidentDesk <your-authorized-sender>"
```

Start the API:

```bash
npm run dev            # Development (Nodemon)
node src/server.js     # Production start command
```

The backend runs at `http://localhost:5000` by default.

### 3. Configure and start the frontend

Open a second terminal:

```bash
cd client
npm ci
```

Copy `client/.env.example` to `client/.env` and set the API base URL:

```env
VITE_API_URL=http://localhost:5000/api
```

Start the frontend:

```bash
npm run dev            # Development (Vite)
npm run build          # Production build -> client/dist
```

Vite runs at `http://localhost:5173` by default.

### 4. Run tests and quality checks

Run commands from the relevant application directory.

```bash
# Frontend
cd client
npm test
npm run lint
npm run format:check
npm run build

# Backend (from a separate terminal)
cd server
npm test
npm run lint
npm run format:check
```

GitHub Actions runs the client and server checks independently.

## Security notes

- Passwords are hashed with bcryptjs; plaintext passwords are not stored.
- Access tokens are signed JWTs and protected routes verify the authenticated user.
- Password-reset tokens are stored as SHA-256 hashes, expire, are single-use, and invalidate existing sessions when the password changes.
- Request validation, rate limiting, security headers, CORS restrictions, and service-layer authorization are applied by the backend.
- Keep `.env` files, API keys, database connection strings, and demo credentials out of version control.

**Email setup:** Resend is used through its HTTPS API. Sending reset emails to arbitrary recipients requires a verified sending domain and an authorised `MAIL_FROM` address. Never put `RESEND_API_KEY` in the frontend or Vercel environment variables.

**Hosting note:** The backend is deployed on Render's Free plan, which may spin down after inactivity. The first request after an idle period can take longer.

## Testing

The latest independent client/server verification reported **168 passing automated tests**: 27 frontend tests and 141 backend tests. ESLint, Prettier, and the Vite production build also passed. The test suites use isolated test doubles and fixtures where appropriate; live deployment workflows were separately smoke-tested against MongoDB Atlas.

## CodeZero — AI-assisted development

CodeZero (the Frigga Cloud VS Code extension) was used in read-only `Ask First` review activities. Findings were independently checked against the source, tests, or database before changes were made and verified.

| Activity | How CodeZero helped | Independent verification and outcome |
| --- | --- | --- |
| **1. Architecture understanding** | Reviewed the initial client/server structure, dependencies, routing, middleware, and test setup. | Findings were checked against the repository; the review informed the database implementation plan. |
| **2. Authentication review** | Reviewed registration, login, bcrypt, JWT validation, middleware, and rate limiting. | Password validation and missing JWT/database-error tests were addressed and verified before the M3 release. |
| **3. Database integration review** | Reviewed MongoDB connection handling, Mongoose models, indexes, health checks, and shutdown behavior. | Production error masking, shutdown cleanup, and connection-concurrency test gaps were addressed and verified. |
| **5. Testing and security review** | Independently reviewed authentication, password recovery, incident permissions, concurrency, database seeding, and responsive UI behavior. | Findings led to password rotation and atomic reset/incident operations; the remediation was covered by automated tests and live database checks. |

Four genuine CodeZero activities (1, 2, 3, and 5) are documented. Activity 4 was not claimed because no separate CodeZero debugging activity was performed. No additional blocking application bugs were identified during the final post-remediation verification (168 passing automated tests and live API/Atlas checks). See [`docs/CODEZERO_USAGE.md`](docs/CODEZERO_USAGE.md) for the activity records.

## Additional documentation

- [`docs/M6_INTEGRATION.md`](docs/M6_INTEGRATION.md) — frontend/backend integration, authentication, and password recovery
- [`docs/M8_DEPLOYMENT.md`](docs/M8_DEPLOYMENT.md) — Render and Vercel deployment configuration
- [`docs/CODEZERO_USAGE.md`](docs/CODEZERO_USAGE.md) — CodeZero activities and independent verification
- [`docs/M4_INCIDENT_MANAGEMENT.md`](docs/M4_INCIDENT_MANAGEMENT.md) — incident API rules and lifecycle

---

**Built as a MERN-stack technical assessment project for the Software Developer Intern assessment at Frigga Cloud Labs.**
