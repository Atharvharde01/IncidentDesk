# Milestone 8 – Production Deployment Guide (Render + Vercel + MongoDB Atlas + Resend)

This guide provides the exact verified configuration to deploy **IncidentDesk – Cloud Incident Management System** as **two completely independent npm applications**:

- **Backend API (`server/`):** Render Web Service
- **Frontend SPA (`client/`):** Vercel
- **Database:** Existing MongoDB Atlas cluster (`incidentdesk_db`)
- **Transactional Email:** Resend HTTPS REST API (`POST https://api.resend.com/emails`)

---

## 1. Independent Application Architecture

`client/` and `server/` each manage their own `package.json`, `package-lock.json`, `node_modules/`, ESLint config, and Prettier config with **no root `package.json`, no root npm workspaces, no root `package-lock.json`, no root `node_modules/`, and no root Prettier/ESLint configs**. Run all commands independently inside `client/` or `server/` (or via `npm --prefix client ...` / `npm --prefix server ...`).

---

## 2. Backend Deployment — Render Web Service

### Service Settings

| Setting               | Exact Value                                           | Notes                                                                                                       |
| --------------------- | ----------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| **Repository**        | `https://github.com/Atharvharde01/IncidentDesk`       | Branch: `main`                                                                                              |
| **Root Directory**    | `server`                                              | Independent Node.js app with `server/package.json` and `server/package-lock.json`                           |
| **Runtime**           | `Node` (`v22.x` LTS)                                  | Native `fetch` is used for Resend HTTPS API                                                                 |
| **Build Command**     | `npm ci --omit=dev`                                   | Installs only production backend dependencies (`0` vulnerabilities; excludes dev/test/lint packages)        |
| **Start Command**     | `node src/server.js`                                  | Runs Node directly so Render `SIGTERM` invokes graceful HTTP + MongoDB shutdown cleanly                     |
| **Health Check Path** | `/api/health/ready`                                   | Returns HTTP `200` only when Express is up **and** MongoDB Atlas `readyState === 1`; returns `503` otherwise |

### Runtime & Reverse Proxy Behavior (`server/src/server.js` & `server/src/app.js`)

- **Port & Host Binding:** `startServer()` reads `process.env.PORT` (injected automatically by Render; never hardcoded to `5000` in production) and binds explicitly to **`0.0.0.0`**.
- **Express `trust proxy`:** In `NODE_ENV=production`, `server/src/app.js` sets **`app.set('trust proxy', 1)`** (one trusted proxy hop for Render's edge reverse proxy; never `true` or `'*'`). This allows `express-rate-limit` to identify distinct client IPs from Render's `X-Forwarded-For` hop while ignoring spoofed extra leftmost forwarded headers. An optional integer override (`TRUST_PROXY_HOPS`, `0`–`5`) is validated in `server/src/config/env.js`.
- **Graceful Shutdown:** Handles `SIGINT`/`SIGTERM` by closing HTTP connections and always attempting MongoDB disconnection within a bounded `10s` timeout.

### Required Render Environment Variables

Configure these in **Render Dashboard → Service → Environment** (never commit secrets to Git):

| Variable         | Example / Required Value                                                                 | Notes                                                                                                          |
| ---------------- | ---------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `NODE_ENV`       | `production`                                                                             | Enables production error masking, `combined` Morgan logs, and `trust proxy = 1`                                |
| `MONGODB_URI`    | `mongodb+srv://<user>:<pass>@<cluster>/incidentdesk_db?retryWrites=true&w=majority`      | Existing Atlas database URI                                                                                    |
| `JWT_SECRET`     | `<cryptographically-random-hex-secret >= 32 chars>`                                      | Generate a fresh production secret (`node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"`) |
| `JWT_EXPIRES_IN` | `1h`                                                                                     | Matches approved 1-hour stateless Bearer JWT policy                                                            |
| `CLIENT_URL`     | `https://YOUR-VERCEL-PROJECT.vercel.app`                                                 | Exact Vercel origin **without a trailing slash** (also normalized via `new URL(...).origin` in CORS & emails)  |
| `RESEND_API_KEY` | `re_...`                                                                                 | **Backend-only.** Never add to Vercel or frontend code                                                         |
| `MAIL_FROM`      | `IncidentDesk <no-reply@your-verified-domain.com>`                                       | Must be an authorized sender on a **verified Resend domain** for sending to arbitrary users                    |

> Note: Render automatically injects `PORT`. Do not hardcode `PORT=5000` on Render.

---

## 3. Production CORS Behavior

Configured in [`server/src/app.js`](../server/src/app.js):

- Normalizes `CLIENT_URL` and incoming `Origin` headers via `new URL(...).origin` so trailing slashes do not break origin matching.
- Allows **only** the exact configured `CLIENT_URL` origin with `credentials: true` (never uses wildcard `*`).
- Rejects arbitrary, subdomain-spoofed, and `http://localhost:5173` browser origins in production by omitting `Access-Control-Allow-Origin`.
- Permits requests with no `Origin` header so Render health checks (`/api/health/ready`) and server-to-server checks work cleanly.

> **Deployment Order Tip:** Deploy Render first (temporarily using a placeholder `CLIENT_URL` if needed), deploy Vercel using the Render URL, then update Render's `CLIENT_URL` to the exact production Vercel URL (`https://your-project.vercel.app`) and redeploy Render.

---

## 4. Frontend Deployment — Vercel

[`client/vercel.json`](../client/vercel.json) configures the official Vercel SPA fallback rewrite for React Router:

```json
{
  "$schema": "https://openapi.vercel.sh/vercel.json",
  "rewrites": [
    {
      "source": "/(.*)",
      "destination": "/index.html"
    }
  ]
}
```

### Vercel Project Settings

| Setting              | Exact Value                                     | Notes                                                                             |
| -------------------- | ----------------------------------------------- | --------------------------------------------------------------------------------- |
| **Repository**       | `https://github.com/Atharvharde01/IncidentDesk` | Branch: `main`                                                                    |
| **Root Directory**   | `client`                                        | Independent React + Vite app with `client/package.json`, `client/package-lock.json`, and `client/vercel.json` |
| **Framework Preset** | `Vite`                                          | Auto-detected inside `client/`                                                    |
| **Install Command**  | `npm ci`                                        | Uses `client/package-lock.json`                                                   |
| **Build Command**    | `npm run build`                                 | Runs `vite build` inside `client/`                                                |
| **Output Directory** | `dist`                                          | Relative to `client/` (`client/dist`)                                             |

### Required Vercel Environment Variable

Configure in **Vercel Dashboard → Project → Settings → Environment Variables** (Production & Preview):

| Variable       | Exact Format                                  | Critical Check                                                                                                                   |
| -------------- | --------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `VITE_API_URL` | `https://YOUR-RENDER-BACKEND.onrender.com/api` | **Must be named `VITE_API_URL` (NOT `VITE_API_BASE_URL`) and MUST include the `/api` suffix.** Trailing slashes are stripped automatically in `client/src/services/api.js`. |

**Never** place `RESEND_API_KEY`, `MONGODB_URI`, or `JWT_SECRET` in Vercel environment variables.

### SPA Direct Routes Supported by `client/vercel.json`

Vercel serves static bundle assets (`/assets/*`, `/favicon.svg`) directly from `dist` and rewrites all React Router paths to `/index.html` with HTTP `200` (preserving query parameters):

- `/login`
- `/register`
- `/forgot-password`
- `/reset-password?token=test`
- `/dashboard`
- `/incidents`
- `/incidents/new`
- `/incidents/:id`
- `/incidents/:id/edit`

---

## 5. Resend Domain Verification & Email Configuration

Render Free blocks outbound SMTP ports `25`, `465`, and `587`. IncidentDesk delivers password-reset emails over HTTPS (`POST https://api.resend.com/emails`) in [`server/src/services/mailService.js`](../server/src/services/mailService.js).

1. Create a Resend API key with **Sending access** and store it in Render as `RESEND_API_KEY`.
2. **Testing mode (`onboarding@resend.dev`):** Resend only permits sending to the **Resend account owner's email address**. Do **not** use `onboarding@resend.dev` for arbitrary users.
3. **Production mode (all users):**
   - In Resend Dashboard → **Domains**, add your custom sending domain and publish the required SPF/DKIM DNS records.
   - Wait until the domain status is **Verified**.
   - Set Render's `MAIL_FROM` to an address on that verified domain (e.g., `IncidentDesk <no-reply@yourdomain.com>`).
   - Confirm `CLIENT_URL` on Render points to your live Vercel URL so reset links open `https://YOUR-VERCEL-PROJECT.vercel.app/reset-password?token=...`.

---

## 6. MongoDB Atlas Network Access

Because Render Web Services on the Free/Starter tier use dynamic outbound IP addresses:

1. Open **MongoDB Atlas → Security → Network Access**.
2. Add Render's published static outbound IP ranges (if on a paid Render plan with static egress) **or** allow `0.0.0.0/0` (Allow Access from Anywhere) when deploying on Render Free, protected by your strong database username/password, TLS (`mongodb+srv://`), and scoped database user privileges on `incidentdesk_db`.
3. Verify the Render deploy logs show `MongoDB connected (database: incidentdesk_db)` and `GET /api/health/ready` returns HTTP `200`.

---

## 7. Post-Deployment Verification Checklist

Run these checks immediately after Render and Vercel deployments complete:

1. **Render Health & Readiness:**
   - `GET https://YOUR-RENDER-BACKEND.onrender.com/api/health` → HTTP `200` (`success: true`)
   - `GET https://YOUR-RENDER-BACKEND.onrender.com/api/health/ready` → HTTP `200` (`database: "connected"`)
2. **Vercel Direct SPA Routes (hard browser reload on each):**
   - `/login`, `/register`, `/forgot-password`, `/reset-password?token=test`, `/dashboard`, `/incidents`, `/incidents/new` all render the React app (no Vercel 404).
3. **CORS Verification:**
   - Sign in on `https://YOUR-VERCEL-PROJECT.vercel.app/login` → confirm zero browser CORS errors and `Access-Control-Allow-Origin` matches the exact Vercel URL.
   - Confirm requests from an unrelated origin do not receive `Access-Control-Allow-Origin`.
4. **End-to-End Application Flow:**
   - Register/Login → refresh `/dashboard` (session restored via `/api/auth/me`) → verify 6 live KPI cards & charts → update profile name → create incident → assign → investigate → resolve with notes → close → verify timestamps → sign out.
5. **Production Password Recovery (Resend):**
   - Request reset via `/forgot-password` → verify email link uses `https://YOUR-VERCEL-PROJECT.vercel.app/reset-password?token=...` (not `localhost`) → reset password → verify prior JWT is invalidated and login succeeds with new password.
6. **Bundle & Secret Audit:**
   - Inspect browser DevTools Network/Sources to verify `RESEND_API_KEY`, `JWT_SECRET`, and `MONGODB_URI` never appear anywhere in client assets or responses.
