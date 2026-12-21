# Milestone 4 – Incident Management, Assignees & Dashboard APIs

This document specifies the backend business logic, authorization rules, lifecycle transitions, search/filtering/pagination behavior, and REST API contracts implemented in **Milestone 4 (M4)** of **IncidentDesk – Cloud Incident Management System**.

---

## 1. Incident Definition

An **incident** is an unexpected software or infrastructure issue that disrupts or degrades a service (for example, a Payment API returning HTTP 500 errors, elevated database latency, slow login responses, or minor UI defects).

IncidentDesk operates as a manual incident workflow management platform — it does not run automated server monitoring agents. Authenticated team members report incidents, assign developers, track investigation, record resolution notes, and close incidents in a single shared workspace.

---

## 2. Application Workflow

```text
Authenticated User
      |
      v
1. Report Incident (POST /api/incidents)        --> status: Open
      |
      v
2. Assign / Edit Details (PATCH /api/incidents/:id)  [Creator only, while Open / Investigating]
      |
      v
3. Start Investigation (PATCH /api/incidents/:id/status -> Investigating) [Creator or Assignee]
      |
      v
4. Resolve with Notes (PATCH /api/incidents/:id/status -> Resolved)       [Creator or Assignee, sets resolvedAt]
      |
      v
5. Close Incident (PATCH /api/incidents/:id/status -> Closed)             [Creator or Assignee, sets closedAt]
```

All M4 endpoints follow the layered architecture:

**Routes -> `authenticate` -> Validators & `validateRequest` -> Controllers -> Services -> Mongoose Models -> MongoDB Atlas**

---

## 3. User Permissions (Shared Workspace Authorization)

IncidentDesk uses a single shared workspace with **no Admin/Manager/Developer roles** in the MVP. Authentication (`authenticate.js`) verifies identity via JWT; authorization is enforced strictly inside `server/src/services/incidentService.js`.

| Operation                                                            | Permitted Users                   | Additional Constraint                                  |
| -------------------------------------------------------------------- | --------------------------------- | ------------------------------------------------------ |
| View all incidents (`GET /api/incidents`)                            | Any authenticated user            | Shared workspace                                       |
| View incident details (`GET /api/incidents/:id`)                     | Any authenticated user            | Valid ObjectId                                         |
| Create incident (`POST /api/incidents`)                              | Any authenticated user            | `createdBy` derived solely from `req.user.id`          |
| Edit details & assignment (`PATCH /api/incidents/:id`)               | **Creator only**                  | Allowed only while status is `Open` or `Investigating` |
| Update status & resolution notes (`PATCH /api/incidents/:id/status`) | **Creator or assigned developer** | Must follow approved lifecycle transitions             |
| Delete incident (`DELETE /api/incidents/:id`)                        | **Creator only**                  | Allowed **only while status is `Open`**                |
| List assignable users (`GET /api/users/assignees`)                   | Any authenticated user            | Safe fields (`id`, `name`, `email`) only               |
| View dashboard statistics (`GET /api/dashboard/summary`)             | Any authenticated user            | Workspace-wide live aggregation                        |

---

## 4. Incident Status Lifecycle

Approved statuses: `Open`, `Investigating`, `Resolved`, `Closed`.

```text
Open  -->  Investigating  -->  Resolved  -->  Closed
```

| Current Status  | Allowed Next Status | Requirements & Server Timestamp Effects                                                      |
| --------------- | ------------------- | -------------------------------------------------------------------------------------------- |
| `Open`          | `Investigating`     | Keeps `resolvedAt: null`, `closedAt: null`                                                   |
| `Investigating` | `Resolved`          | Requires non-empty `resolutionNotes`; sets `resolvedAt = new Date()`, keeps `closedAt: null` |
| `Resolved`      | `Closed`            | Preserves existing `resolvedAt` and `resolutionNotes`; sets `closedAt = new Date()`          |
| `Closed`        | _(none)_            | Terminal state; reopening is not allowed in the MVP                                          |

- Skipping states (`Open -> Resolved`, `Open -> Closed`, `Investigating -> Closed`), backward transitions, and reopening `Closed` incidents are rejected with `HTTP 400`.
- Clients can never supply `resolvedAt` or `closedAt`; both are strictly server-managed.

---

## 5. Database Model (`incidents` Collection)

Implemented in `server/src/models/Incident.js` referencing `users` (`server/src/models/User.js`):

- `title` (`String`, required, trimmed, 3–120 chars via validation)
- `description` (`String`, required, trimmed, 1–3000 chars via validation)
- `affectedService` (`String`, required, trimmed, 2–100 chars via validation)
- `environment` (`Development` | `Staging` | `Production`, default `Production`)
- `severity` (`Low` | `Medium` | `High` | `Critical`, default `Medium`)
- `status` (`Open` | `Investigating` | `Resolved` | `Closed`, default `Open`)
- `assignedTo` (`ObjectId` ref `User`, optional, default `null`, existence verified in `users`)
- `createdBy` (`ObjectId` ref `User`, required, derived exclusively from `req.user.id`)
- `resolutionNotes` (`String`, trimmed, default `""`, max 3000 chars, required when resolving)
- `resolvedAt` (`Date`, default `null`, server-managed)
- `closedAt` (`Date`, default `null`, server-managed)
- `createdAt`, `updatedAt` (Mongoose timestamps)

---

## 6. API Contracts & Examples

All endpoints below require `Authorization: Bearer <accessToken>`.

### Endpoint Summary

| Method   | Endpoint                    | Purpose                                                          |
| -------- | --------------------------- | ---------------------------------------------------------------- |
| `POST`   | `/api/incidents`            | Create a new incident                                            |
| `GET`    | `/api/incidents`            | List incidents with filtering, search, pagination, and sorting   |
| `GET`    | `/api/incidents/:id`        | Retrieve single incident details                                 |
| `PATCH`  | `/api/incidents/:id`        | Update incident details and assignment (creator only)            |
| `PATCH`  | `/api/incidents/:id/status` | Transition status and add resolution notes (creator or assignee) |
| `DELETE` | `/api/incidents/:id`        | Delete an `Open` incident (creator only)                         |
| `GET`    | `/api/users/assignees`      | Retrieve users available for assignment (alphabetical)           |
| `GET`    | `/api/dashboard/summary`    | Retrieve workspace-wide incident statistics                      |

### `POST /api/incidents`

**Request:**

```json
{
  "title": "Payment API returning HTTP 500",
  "description": "Payment requests are failing intermittently in production.",
  "affectedService": "Payment Service",
  "environment": "Production",
  "severity": "Critical",
  "assignedTo": "6766c9f4b3e2a10012345679"
}
```

**Response (`201 Created`):**

```json
{
  "success": true,
  "message": "Incident created successfully",
  "data": {
    "incident": {
      "id": "6766ca20b3e2a10012345680",
      "title": "Payment API returning HTTP 500",
      "description": "Payment requests are failing intermittently in production.",
      "affectedService": "Payment Service",
      "environment": "Production",
      "severity": "Critical",
      "status": "Open",
      "assignedTo": {
        "id": "6766c9f4b3e2a10012345679",
        "name": "Dev Two",
        "email": "dev2@example.com"
      },
      "createdBy": {
        "id": "6766c9f4b3e2a10012345678",
        "name": "Atharv",
        "email": "atharv@example.com"
      },
      "resolutionNotes": "",
      "resolvedAt": null,
      "closedAt": null,
      "createdAt": "2026-12-21T10:00:00.000Z",
      "updatedAt": "2026-12-21T10:00:00.000Z"
    }
  }
}
```

### `GET /api/incidents`

**Query Parameters:**

| Parameter     | Type / Allowed Values                                                                                   | Default  |
| ------------- | ------------------------------------------------------------------------------------------------------- | -------- |
| `status`      | `Open`, `Investigating`, `Resolved`, `Closed`                                                           | _(all)_  |
| `severity`    | `Low`, `Medium`, `High`, `Critical`                                                                     | _(all)_  |
| `environment` | `Development`, `Staging`, `Production`                                                                  | _(all)_  |
| `assignedTo`  | Canonical 24-hex MongoDB ObjectId                                                                       | _(all)_  |
| `createdBy`   | Canonical 24-hex MongoDB ObjectId                                                                       | _(all)_  |
| `search`      | Case-insensitive string (max 100 chars; regex-escaped across `title`, `description`, `affectedService`) | _(none)_ |
| `page`        | Integer >= 1                                                                                            | `1`      |
| `limit`       | Integer 1–100                                                                                           | `10`     |
| `sort`        | `desc` / `-createdAt` (newest first) or `asc` / `createdAt` (oldest first)                              | `desc`   |

**Response (`200 OK`):**

```json
{
  "success": true,
  "data": {
    "incidents": [],
    "pagination": {
      "page": 1,
      "limit": 10,
      "total": 0,
      "totalPages": 0
    }
  }
}
```

### `GET /api/incidents/:id`

**Response (`200 OK`):**

```json
{
  "success": true,
  "data": {
    "incident": { "...": "populated incident object" }
  }
}
```

### `PATCH /api/incidents/:id`

Editable fields only: `title`, `description`, `affectedService`, `environment`, `severity`, `assignedTo` (`ObjectId` or `null` to unassign). At least one field must be provided.

**Request:**

```json
{
  "severity": "High",
  "assignedTo": "6766c9f4b3e2a10012345679"
}
```

**Response (`200 OK`):** Returns `{ success: true, message: "Incident updated successfully", data: { incident } }`.

### `PATCH /api/incidents/:id/status`

**Investigating Request:**

```json
{ "status": "Investigating" }
```

**Resolving Request:**

```json
{
  "status": "Resolved",
  "resolutionNotes": "Payment gateway configuration fixed."
}
```

**Closing Request:**

```json
{ "status": "Closed" }
```

**Response (`200 OK`):** Returns `{ success: true, message: "Incident status updated successfully", data: { incident } }`.

### `DELETE /api/incidents/:id`

**Response (`200 OK`):**

```json
{
  "success": true,
  "message": "Incident deleted successfully",
  "data": {
    "id": "6766ca20b3e2a10012345680"
  }
}
```

### `GET /api/users/assignees`

Returns up to 100 registered users sorted alphabetically by `name` ascending (`passwordHash` never selected or returned).

**Response (`200 OK`):**

```json
{
  "success": true,
  "data": {
    "users": [
      { "id": "6766c9f4b3e2a10012345678", "name": "Atharv", "email": "atharv@example.com" },
      { "id": "6766c9f4b3e2a10012345679", "name": "Dev Two", "email": "dev2@example.com" }
    ]
  }
}
```

### `GET /api/dashboard/summary`

Computes all workspace counters in a single MongoDB `$group` aggregation over `incidents` (no separate counter tables).

**Response (`200 OK`):**

```json
{
  "success": true,
  "data": {
    "summary": {
      "totalIncidents": 12,
      "openIncidents": 4,
      "investigatingIncidents": 3,
      "criticalIncidents": 2,
      "resolvedIncidents": 3,
      "closedIncidents": 2
    }
  }
}
```

---

## 7. Security Decisions

- **JWT Required Everywhere:** `router.use(authenticate)` protects every route under `/api/incidents`, `/api/users`, and `/api/dashboard`.
- **Service-Layer Authorization:** Ownership (`createdBy === req.user.id`) and status-update rights (`createdBy` or `assignedTo`) are enforced inside `incidentService.js`, not just controllers.
- **Mass-Assignment Prevention:** Strict body allowlist guards reject unexpected or protected fields (`_id`, `createdBy`, `status` on details PATCH, `resolvedAt`, `closedAt`, `passwordHash`, `$`-prefixed or `__`-prefixed keys) with `HTTP 400`, and `incidentService.js` explicitly copies only allowlisted fields as defense-in-depth.
- **Canonical ObjectId Validation:** All `:id`, `assignedTo`, and `createdBy` identifiers are checked with `/^[0-9a-fA-F]{24}$/` + `mongoose.Types.ObjectId.isValid()`.
- **Assignee Existence Check:** `User.exists({ _id: assignedTo })` verifies target assignees exist in MongoDB before saving.
- **Safe Regex Search:** User search terms are trimmed, capped at 100 characters, and escaped via `escapeRegex()` to prevent ReDoS and regex injection.
- **Safe Population:** Populated `createdBy` and `assignedTo` objects select `'name email'` only and are formatted to `{ id, name, email }`; `passwordHash` is never populated or serialized.

---

## 8. Error Responses

| HTTP Status               | Meaning                    | Example Scenarios                                                                                                                                                                                         |
| ------------------------- | -------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `400 Bad Request`         | Validation or rule failure | Missing/invalid fields, disallowed protected fields, invalid ObjectId, nonexistent `assignedTo`, invalid status transition, missing `resolutionNotes` when resolving, `limit > 100`, `search > 100` chars |
| `401 Unauthorized`        | Unauthenticated            | Missing, malformed, expired, invalid, or deleted-user Bearer JWT                                                                                                                                          |
| `403 Forbidden`           | Unauthorised               | Non-creator editing details or deleting; non-creator/non-assignee updating status                                                                                                                         |
| `404 Not Found`           | Resource missing           | Incident ID does not exist                                                                                                                                                                                |
| `409 Conflict`            | Invalid resource state     | Editing a `Resolved` or `Closed` incident; deleting an `Investigating`, `Resolved`, or `Closed` incident                                                                                                  |
| `503 Service Unavailable` | Database outage            | MongoDB unreachable during query or authentication lookup                                                                                                                                                 |
