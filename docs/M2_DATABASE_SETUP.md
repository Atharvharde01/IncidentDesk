# Milestone 2 – MongoDB Atlas & Database Setup Guide

This guide documents how to configure MongoDB Atlas and connect the IncidentDesk Express backend (`server/`) to the `incidentdesk_db` database.

> **Security Reminder:** Never commit `server/.env` or paste real database passwords, usernames, or cluster connection strings into documentation, source code, or Git history.

---

## 1. MongoDB Atlas Configuration

1. Sign in to [MongoDB Atlas](https://cloud.mongodb.com/) and select your project.
2. Provision an **M0 Free** (or higher) cluster in your preferred cloud region.
3. Verify the target database and collections (optional — Mongoose also creates them automatically on first write):
   - **Database name:** `incidentdesk_db`
   - **Collections:**
     - `users`
     - `incidents`
4. Open **Connect** -> **Drivers** (Node.js) to obtain your `mongodb+srv://` connection string template:

   ```text
   mongodb+srv://<username>:<password>@<cluster-url>/incidentdesk_db?retryWrites=true&w=majority
   ```

---

## 2. Database User Configuration

1. In MongoDB Atlas, navigate to **Security** -> **Database Access**.
2. Click **Add New Database User**.
3. Choose **Password** authentication and create a dedicated application user with a strong password.
4. Grant the least-privilege role required for application development:
   - **Built-in Role:** `Read and write to any database` (or scoped specifically to `incidentdesk_db` with `readWrite`).
5. Avoid using admin/root credentials for routine application access.
6. If your password contains special URL characters (such as `@`, `:`, `/`, `#`, `%`, `?`), URL-encode them before placing the password into `MONGODB_URI`.

---

## 3. Network Access (IP Allowlist)

1. In MongoDB Atlas, navigate to **Security** -> **Network Access**.
2. Click **Add IP Address**.
3. For local development, add your current workstation IP address (**Add Current IP Address**).
4. Wait until the rule status changes from **Pending** to **Active** before starting the backend.
5. Avoid leaving `0.0.0.0/0` open permanently unless required for a cloud deployment environment paired with strong credentials.

---

## 4. Environment Variables

Copy `server/.env.example` to `server/.env` and supply your local values. `server/.env` is excluded by `.gitignore`.

### Template (`server/.env.example`)

```env
PORT=5000
NODE_ENV=development
CLIENT_URL=http://localhost:5173
MONGODB_URI=mongodb+srv://<username>:<password>@<cluster-url>/incidentdesk_db?retryWrites=true&w=majority
JWT_SECRET=
```

### Variable Reference (M2)

| Variable      | Required in M2 | Description                                                                                            |
| ------------- | -------------- | ------------------------------------------------------------------------------------------------------ |
| `PORT`        | Yes            | Valid TCP port (`1`–`65535`), typically `5000`                                                         |
| `NODE_ENV`    | Yes            | One of `development`, `test`, or `production`                                                          |
| `CLIENT_URL`  | Yes            | Allowed frontend origin for CORS (`http://localhost:5173`)                                             |
| `MONGODB_URI` | Yes            | MongoDB connection string (`mongodb://` or `mongodb+srv://`). Must use `MONGODB_URI` (not `MONGO_URL`) |
| `JWT_SECRET`  | No (M3)        | Reserved for JWT signing in Milestone 3                                                                |

> **Database Name Behavior:** If your `MONGODB_URI` includes `/incidentdesk_db` in its path, Mongoose uses it directly. If the URI path is `/` (no database name specified), `server/src/config/database.js` automatically defaults `dbName` to `incidentdesk_db` so records never land in MongoDB's default `test` database.

---

## 5. Database Connection & Verification

### Startup Sequence

When running `npm run dev` inside `server/` (or `npm.cmd --prefix server run dev` in Windows PowerShell):

1. `server/src/config/env.js` loads `server/.env`.
2. `validateEnv()` validates `PORT`, `NODE_ENV`, `CLIENT_URL`, and `MONGODB_URI`.
3. `connectDatabase()` connects Mongoose to MongoDB Atlas (`incidentdesk_db`).
4. Express binds to `PORT` **only after** MongoDB connects. If MongoDB is unreachable, the server logs a safe error (with URI credentials redacted) and exits with code `1`.
5. Sending `Ctrl+C` (`SIGINT`) or `SIGTERM` stops the HTTP server first and then calls `disconnectDatabase()`.

### Health & Readiness Verification

Once the server is running:

- **Liveness:** `GET http://localhost:5000/api/health` -> `HTTP 200`

  ```json
  {
    "success": true,
    "message": "IncidentDesk API is running",
    "timestamp": "2026-12-21T00:00:00.000Z"
  }
  ```

- **Database Readiness:** `GET http://localhost:5000/api/health/ready` -> `HTTP 200` when connected (`HTTP 503` if disconnected)

  ```json
  {
    "success": true,
    "message": "Application and database are ready",
    "database": "connected"
  }
  ```

---

## 6. Troubleshooting

| Symptom                                                                | Likely Cause                                                                                   | Resolution                                                                                                |
| ---------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| `Environment configuration validation failed: MONGODB_URI is required` | `server/.env` missing or still uses `MONGO_URL` instead of `MONGODB_URI`                       | Ensure `server/.env` exists and defines `MONGODB_URI`                                                     |
| `MONGODB_URI contains unreplaced placeholder values`                   | `<username>`, `<password>`, or `<cluster-url>` left in `server/.env`                           | Replace placeholders with your actual Atlas credentials and cluster host                                  |
| `MongoServerSelectionError` / connection timeout                       | Current IP not allowlisted in Atlas Network Access or firewall blocking port `27017` / SRV DNS | Add your current IP in Atlas **Network Access** and verify outbound internet/DNS access                   |
| `Authentication failed` (`bad auth`)                                   | Incorrect database username/password or unescaped special characters                           | Verify credentials in Atlas **Database Access** and URL-encode special characters in the password         |
| `GET /api/health/ready` returns `503`                                  | Database disconnected or still connecting                                                      | Check server console logs for sanitized MongoDB connection errors and verify cluster status in Atlas      |
| PowerShell blocks `npm` (`npm.ps1 cannot be loaded`)                   | Windows PowerShell script execution policy                                                     | Use `npm.cmd` (for example, `npm.cmd run dev:server`, `npm.cmd test`) or run in Command Prompt / Git Bash |
