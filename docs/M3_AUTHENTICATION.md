# Milestone 3 – Authentication & Security Architecture

This document describes the authentication system implemented in Milestone 3 (M3) of **IncidentDesk – Cloud Incident Management System**.

> **Scope:** Stateless JWT access-token authentication (`HS256`), `bcryptjs` password hashing (12 rounds), input validation, endpoint rate limiting, and authenticated user retrieval (`GET /api/auth/me`). All registered users collaborate in one shared workspace (no refresh tokens, RBAC, password reset, or email verification in the MVP).

---

## 1. Authentication Architecture

Authentication follows the layered Express ES Modules architecture without adding extra database collections — credentials and profiles live in the existing MongoDB `users` collection (`server/src/models/User.js`).

```text
Client Request
      |
      v
Express Security Middleware (Helmet -> CORS -> Morgan -> JSON Parser)
      |
      v
authRoutes.js (/api/auth)
  |-- POST /register --> registerRateLimiter -> registerValidators -> validateRequest -> authController.register -> authService.registerUser
  |-- POST /login    --> loginRateLimiter    -> loginValidators    -> validateRequest -> authController.login    -> authService.loginUser
  |-- GET  /me       --> authenticate (JWT + MongoDB user lookup)                     -> authController.me
      |
      v
JSON Response (or Centralised Error Handler)
```

### Module Responsibilities

| File                                       | Responsibility                                                                                                                         |
| ------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------- |
| `server/src/routes/authRoutes.js`          | Endpoint wiring and dedicated registration/login rate limiters                                                                         |
| `server/src/validators/authValidators.js`  | `express-validator` rules for registration and login payloads                                                                          |
| `server/src/middleware/validateRequest.js` | Formats validation errors (`field`, `message`) as HTTP 400 without echoing submitted values                                            |
| `server/src/middleware/authenticate.js`    | Parses `Authorization: Bearer <token>`, verifies JWT, validates ObjectId subject, confirms user exists in MongoDB, attaches `req.user` |
| `server/src/controllers/authController.js` | Thin HTTP request/response handlers (zero database logic)                                                                              |
| `server/src/services/authService.js`       | Registration, login, bcrypt hashing/comparison, user lookup, and user sanitization                                                     |
| `server/src/utils/generateToken.js`        | Signs `HS256` JWT access tokens with minimal registered claims                                                                         |

---

## 2. Registration Workflow (`POST /api/auth/register`)

1. `registerRateLimiter` enforces at most 10 requests per hour per IP.
2. `registerValidators` + `validateRequest` validate:
   - `name`: required string, trimmed, 2–80 characters.
   - `email`: required string, trimmed, valid email format, lowercased.
   - `password`: required string, minimum 8 characters, maximum **72 UTF-8 bytes** (matching bcrypt's input byte limit).
3. `authService.registerUser` normalizes `name` and `email` and checks whether an account with that email already exists (HTTP `409` if found).
4. Hashes `password` with `bcryptjs` using **12 salt rounds**.
5. Creates the `User` document storing `passwordHash` (never plain text). If concurrent requests race past the pre-check, MongoDB's unique `email` index raises error code `11000`, which is mapped cleanly to HTTP `409` without exposing database internals.
6. Calls `generateToken(user._id)` and returns HTTP `201` with the sanitized user `{ id, name, email }`, `accessToken`, `tokenType: "Bearer"`, and numeric `expiresIn` seconds.

---

## 3. Login Workflow (`POST /api/auth/login`)

1. `loginRateLimiter` enforces at most 10 requests per 15 minutes per IP.
2. `loginValidators` + `validateRequest` enforce the **same email and password validation policy** as registration:
   - `email`: required string, trimmed, valid email format, lowercased.
   - `password`: required string, minimum `8` characters, maximum **72 UTF-8 bytes** (`Buffer.byteLength(value, 'utf8') <= 72`), safely handling multibyte UTF-8 characters without logging or echoing submitted values.
3. `authService.loginUser` queries `User.findOne({ email }).select('+passwordHash')` because `passwordHash` has `select: false` on the schema.
4. If the user does not exist, `bcrypt.compare` still executes against a dummy 12-round hash to reduce timing-based account enumeration, then throws HTTP `401` (`"Invalid email or password"`).
5. If the user exists, `bcrypt.compare(password, user.passwordHash)` verifies the credential; mismatches throw the **exact same** generic HTTP `401` (`"Invalid email or password"`), never revealing whether the email is registered.
6. On success, signs a fresh JWT and returns HTTP `200` with the same response structure as registration (`passwordHash` never returned).

---

## 4. Password Hashing

- **Library:** `bcryptjs`
- **Cost Factor:** `12` salt rounds (`BCRYPT_SALT_ROUNDS = 12`).
- **Consistent 72-Byte Limit Protection:** Both registration and login validate `min: 8` characters and `Buffer.byteLength(password, 'utf8') <= 72` in `server/src/validators/authValidators.js` so multibyte UTF-8 characters cannot be silently truncated or processed inconsistently by bcrypt.
- **Storage & Exposure:** Only `passwordHash` is persisted. `User.js` enforces `select: false` and strips `passwordHash` in `toJSON` / `toObject`; `authService.formatUser()` explicitly returns only `{ id, name, email }`. Submitted passwords are never logged or echoed in error payloads.

---

## 5. JWT Generation (`server/src/utils/generateToken.js`)

- **Library:** `jsonwebtoken`
- **Algorithm:** `HS256` (`JWT_ALGORITHM = 'HS256'`)
- **Secret:** `process.env.JWT_SECRET` (validated at startup for >= 32 characters; never logged or returned)
- **Expiry:** Derived from `JWT_EXPIRES_IN` (defaults to `1h` = `3600` seconds; bounded `1s`–`24h`)
- **Claims:** Minimal registered claims only — empty custom payload `{}` with:
  - `sub`: User MongoDB ObjectId string
  - `iss`: `'incidentdesk-api'`
  - `aud`: `'incidentdesk-client'`
  - `iat` / `exp`: Issued-at and expiration timestamps
- **Excluded Data:** Passwords, password hashes, email addresses, and unnecessary personal fields are never placed inside tokens. Generated tokens are never logged.

---

## 6. JWT Verification & Protected Routes (`server/src/middleware/authenticate.js`)

Protected routes apply the `authenticate` middleware:

1. Reads `Authorization` header and requires strict `Bearer <token>` syntax.
2. Verifies signature, `algorithms: ['HS256']`, `issuer: 'incidentdesk-api'`, `audience: 'incidentdesk-client'`, and `exp` via `jwt.verify()`.
3. Validates `payload.sub` as a canonical 24-hex MongoDB ObjectId before querying MongoDB.
4. Confirms the referenced user still exists via `authService.getUserById(subject)`.
5. Attaches sanitized `{ id, name, email }` to `req.user` and calls `next()`.
6. Missing, malformed, invalid-signature, wrong-algorithm, expired, tampered, invalid-subject, or deleted-user tokens all return HTTP `401` with generic messages that never expose verification internals. Database network outages propagate cleanly to `errorHandler` (HTTP `503`).

> **Authentication vs. Authorisation:** `authenticate` verifies _who_ the caller is. Resource-level authorisation (incident ownership/assignment rules) belongs to Milestone 4.

---

## 7. API Request & Response Examples

### `POST /api/auth/register` (Public)

**Request:**

```json
{
  "name": "Atharv",
  "email": "atharv@example.com",
  "password": "StrongPassword123"
}
```

**Response (`201 Created`):**

```json
{
  "success": true,
  "message": "Account created successfully",
  "data": {
    "user": {
      "id": "6766c9f4b3e2a10012345678",
      "name": "Atharv",
      "email": "atharv@example.com"
    },
    "accessToken": "<jwt-access-token>",
    "tokenType": "Bearer",
    "expiresIn": 3600
  }
}
```

**Conflict (`409 Conflict`):**

```json
{
  "success": false,
  "message": "An account with this email already exists"
}
```

### `POST /api/auth/login` (Public)

**Request:**

```json
{
  "email": "atharv@example.com",
  "password": "StrongPassword123"
}
```

**Response (`200 OK`):**

```json
{
  "success": true,
  "message": "Login successful",
  "data": {
    "user": {
      "id": "6766c9f4b3e2a10012345678",
      "name": "Atharv",
      "email": "atharv@example.com"
    },
    "accessToken": "<jwt-access-token>",
    "tokenType": "Bearer",
    "expiresIn": 3600
  }
}
```

**Invalid Credentials (`401 Unauthorized` — identical for unknown email and wrong password):**

```json
{
  "success": false,
  "message": "Invalid email or password"
}
```

### `GET /api/auth/me` (Protected — `Authorization: Bearer <token>`)

**Response (`200 OK`):**

```json
{
  "success": true,
  "data": {
    "user": {
      "id": "6766c9f4b3e2a10012345678",
      "name": "Atharv",
      "email": "atharv@example.com"
    }
  }
}
```

**Unauthenticated / Invalid Token (`401 Unauthorized`):**

```json
{
  "success": false,
  "message": "Invalid or expired authentication token"
}
```

**Validation Failure (`400 Bad Request`):**

```json
{
  "success": false,
  "message": "Validation failed",
  "errors": [{ "field": "email", "message": "Please provide a valid email address" }]
}
```

**Rate Limit Exceeded (`429 Too Many Requests`):**

```json
{
  "success": false,
  "message": "Too many login attempts. Please try again later."
}
```

---

## 8. Environment Variables

Defined in `server/.env.example` (placeholders only; real values live exclusively in ignored `server/.env`):

```env
JWT_SECRET=<generate-at-least-32-char-random-secret>
JWT_EXPIRES_IN=1h
```

| Variable         | Required                | Validation Rule                                                                        |
| ---------------- | ----------------------- | -------------------------------------------------------------------------------------- |
| `JWT_SECRET`     | Yes                     | Required at startup, non-placeholder, minimum 32 characters (never logged or returned) |
| `JWT_EXPIRES_IN` | Optional (default `1h`) | Positive integer seconds or duration string (`s`, `m`, `h`, `d`) up to `86400s` (24h)  |

Generate a cryptographically random local secret via:

```bash
node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"
```

---

## 9. Rate Limiting & Deployment Considerations

Configured in `server/src/routes/authRoutes.js` with `express-rate-limit` (`standardHeaders: true`, `legacyHeaders: false`, built-in `MemoryStore`):

| Endpoint                  | Limit            | Window                           | Status on Limit         |
| ------------------------- | ---------------- | -------------------------------- | ----------------------- |
| `POST /api/auth/register` | 10 requests / IP | 1 hour (`60 * 60 * 1000` ms)     | `429 Too Many Requests` |
| `POST /api/auth/login`    | 10 requests / IP | 15 minutes (`15 * 60 * 1000` ms) | `429 Too Many Requests` |

- No global rate limiter is attached unnecessarily; limits target abuse-prone authentication routes.
- Responses emit standard `RateLimit-Limit`, `RateLimit-Remaining`, and `RateLimit-Reset` headers and return safe generic JSON messages.
- **`MemoryStore` Operational Behavior (Accepted for Single-Instance MVP):**
  - `MemoryStore` is **process-local** in Node.js memory.
  - Rate-limit counters **reset when the server process restarts**.
  - Multiple running backend instances **do not share counters** (a distributed store such as Redis would be required for horizontally scaled deployments).
- **Reverse Proxy & `trust proxy` (Deferred to M8 Deployment):**
  - `app.set('trust proxy', ...)` is intentionally **not** enabled blindly in M3, as trusting arbitrary `X-Forwarded-For` headers without a known proxy topology allows IP spoofing.
  - When deploying behind a managed reverse proxy in Milestone 8, `trust proxy` must be configured explicitly to match the deployment's trusted proxy hop count.

---

## 10. Security Measures & Unique Index Verification

- `bcryptjs` with 12 salt rounds and consistent `8` char min / `72` UTF-8 byte max validation across both registration and login.
- Strict `HS256` verification with `iss`, `aud`, `exp`, canonical 24-hex ObjectId `sub`, and live MongoDB user lookup (with database outages returning HTTP `503` rather than `401`).
- Identical generic `401` login response plus dummy bcrypt comparison for unknown emails.
- `validateRequest` strips submitted input values (`err.value`) so passwords are never echoed in validation errors.
- Duplicate email registration race conditions (`E11000`) map cleanly to HTTP `409`.
- **MongoDB Unique Email Index Verified (Read-Only):**
  - `server/src/models/User.js` declares `email: { unique: true }`. Because Mongoose defaults to `autoIndex: true` (not overridden in `database.js`), Mongoose builds the unique index on startup in development.
  - A strict read-only inspection of live Atlas `incidentdesk_db.users` (`autoIndex: false`, zero models loaded, zero writes) confirmed the index exists:
    ```json
    { "v": 2, "key": { "email": 1 }, "name": "email_1", "unique": true }
    ```
  - If `autoIndex` is disabled in a future production deployment, ensure the index is provisioned explicitly via `db.users.createIndex({ email: 1 }, { unique: true })` or `User.syncIndexes()`.
- Existing M2 production error masking (`errorHandler.js`), Helmet, CORS, and `.gitignore` secret exclusion remain enforced.

---

## 11. Accepted MVP Limitations, Deferred Deployment Work & Future M4 Scope

### Accepted MVP Limitations (Intentional Trade-offs)

- **Registration Email Enumeration Trade-off (Low Severity):** `POST /api/auth/register` intentionally returns `HTTP 409` for an already-registered email and `HTTP 201` for a new account to give clear user feedback during registration. Registration rate limiting (`10 req/hr/IP`) mitigates repeated probing. A privacy-sensitive future deployment could replace this with generic registration responses paired with email verification.
- **Stateless Token Non-Revocation:** Access tokens expire after `1h` by default (`JWT_EXPIRES_IN`). Logout is handled client-side in M5 by clearing the locally stored token; already-issued stateless JWTs remain valid until `exp` because no server-side revocation list or refresh-token table is used in this MVP.
- **Process-Local Rate Limiting:** `express-rate-limit` uses `MemoryStore` (process-local, resets on restart, not shared across instances).

### Deferred Deployment Improvements (M8)

- Configure Express `trust proxy` explicitly for the chosen cloud reverse-proxy topology.
- Evaluate external shared rate-limit storage if deploying multiple backend instances.
- Review `autoIndex` and explicit index creation strategy for production clusters.

### Future Scope (M4 & Later — Not Implemented in M3)

- Incident CRUD APIs (`POST/GET/PATCH/DELETE /api/incidents`), incident validation, assignee lookup (`GET /api/users/assignees`), dashboard summary (`GET /api/dashboard/summary`), and resource-level ownership/authorisation rules (M4).
- React authentication pages, frontend token storage, and incident UI (M5–M6).
- Refresh tokens, password reset, email verification, and RBAC (excluded from MVP).
