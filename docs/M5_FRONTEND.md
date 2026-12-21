# Milestone 5 – React Frontend Design & Development (UI Preview)

This document specifies the design system, routes, reusable component architecture, animation strategy, responsive behavior, M3/M4 backend alignment rules, and intentional **M5 UI Preview** boundary implemented in **Milestone 5 (M5)** of **IncidentDesk – Cloud Incident Management System**.

> **M5 Scope Boundary:** Milestone 5 builds the complete JavaScript/JSX React interface using centralized mock preview fixtures (`client/src/data/mockData.js`) and local preview state (`client/src/context/PreviewWorkspaceContext.jsx`). **Live backend integration (`POST /api/auth/*`, `/api/incidents/*`, `/api/users/assignees`, `/api/dashboard/summary`), authentication session handling, and MongoDB persistence are intentionally deferred to Milestone 6.**

---

## 1. Visual Theme & Design System

IncidentDesk uses a **Premium Modern Light SaaS Dashboard** theme built on centralized CSS custom properties in [`client/src/styles/tokens.css`](../client/src/styles/tokens.css) alongside [`global.css`](../client/src/styles/global.css), [`layout.css`](../client/src/styles/layout.css), and [`components.css`](../client/src/styles/components.css).

### Color Palette

| Role                           | Token                 | Value                                                       |
| ------------------------------ | --------------------- | ----------------------------------------------------------- |
| Application canvas             | `--id-bg`             | `#F5F7FB`                                                   |
| Primary card surface           | `--id-surface`        | `#FFFFFF`                                                   |
| Subtle surface / table header  | `--id-surface-subtle` | `#F8FAFC`                                                   |
| Primary text                   | `--id-text-primary`   | `#172033`                                                   |
| Secondary text                 | `--id-text-secondary` | `#64748B`                                                   |
| Primary Indigo accent          | `--id-accent`         | `#4F46E5`                                                   |
| Border                         | `--id-border`         | `#E5EAF2`                                                   |
| Glass overlay (sidebar/header) | `--id-glass-bg`       | `rgba(255, 255, 255, 0.84)` + `backdrop-filter: blur(14px)` |

### Restrained Semantic Color Scales

- **Severity badges & chart bars:** `Low` (Green `#16A34A`), `Medium` (Amber `#D97706`), `High` (Orange `#EA580C`), `Critical` (Red `#DC2626`).
- **Status badges & donut slices:** `Open` (Blue `#2563EB`), `Investigating` (Indigo `#4F46E5`), `Resolved` (Green `#16A34A`), `Closed` (Neutral Slate `#64748B`).

### Typography & Brand Assets

- **Font family:** Self-hosted `Inter` (`@fontsource/inter` weights 400, 500, 600, 700) with `tabular-nums` (`.id-tabular`) for KPI figures, timestamps, and pagination counters.
- **Brand logos (real SVG image assets rendered via `<img>`):**
  - Full wordmark: `client/src/assets/incidentdesk-logo.svg` (sidebar, mobile drawer, desktop & mobile auth layouts)
  - Compact mark: `client/src/assets/incidentdesk-mark.svg` (collapsed desktop sidebar)
  - Browser favicon: `client/public/favicon.svg`
- **Icons:** Exclusively `lucide-react` (zero emojis or mixed icon libraries).

---

## 2. Installed Frontend UI Libraries (JavaScript Only)

| Package             | Version   | Purpose                                                                                                                                                              |
| ------------------- | --------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `motion`            | `^15.0.3` | Subtle page transitions, staggered KPI entrance, active sidebar pill (`layoutId`), animated mobile drawer & modals, wrapped in `<MotionConfig reducedMotion="user">` |
| `recharts`          | `^3.11.3` | Responsive Severity BarChart and Status Donut PieChart on the Dashboard                                                                                              |
| `sonner`            | `^2.0.8`  | Clean non-blocking toast notifications for local UI preview actions and validation alerts                                                                            |
| `@fontsource/inter` | `^5.3.2`  | Local Inter font assets bundled with Vite                                                                                                                            |
| `bootstrap`         | `^5.3.9`  | Utility spacing/flex classes supporting custom design tokens                                                                                                         |
| `lucide-react`      | `^1.94.0` | Consistent vector UI iconography                                                                                                                                     |

No TypeScript (`.ts`/`.tsx`) files, Tailwind CSS, or competing component frameworks were introduced.

---

## 3. Application Routes & Pages

Configured in [`client/src/routes/AppRoutes.jsx`](../client/src/routes/AppRoutes.jsx):

| Route                 | Layout       | Page Component            | Purpose                                                                                                                         |
| --------------------- | ------------ | ------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `/`                   | Redirect     | —                         | Redirects cleanly to `/dashboard`                                                                                               |
| `/login`              | `AuthLayout` | `LoginPage.jsx`           | Split SaaS sign-in UI with M3 validation and M6 preview banner                                                                  |
| `/register`           | `AuthLayout` | `RegisterPage.jsx`        | Registration UI with live UTF-8 byte counter (`<= 72` bytes) and confirm password check                                         |
| `/dashboard`          | `AppLayout`  | `DashboardPage.jsx`       | 6 KPI metric cards, Recharts Severity & Status charts, Recent Incidents list, Empty State preview toggle                        |
| `/incidents`          | `AppLayout`  | `IncidentsPage.jsx`       | Search bar, 5 filters (Status, Severity, Environment, Assignee, Creator), sorting, pagination, desktop table / mobile cards     |
| `/incidents/new`      | `AppLayout`  | `CreateIncidentPage.jsx`  | Validated incident reporting form aligned with M4 fields                                                                        |
| `/incidents/:id`      | `AppLayout`  | `IncidentDetailsPage.jsx` | 4-stage `WorkflowProgress` stepper, lifecycle action controls, Ownership & Timeline cards, Resolution Notes, permission preview |
| `/incidents/:id/edit` | `AppLayout`  | `EditIncidentPage.jsx`    | Creator-only edit form with read-only edit locks for `Resolved` / `Closed` incidents                                            |
| `*`                   | `AppLayout`  | `NotFoundPage.jsx`        | Branded 404 recovery screen                                                                                                     |

---

## 4. Component Architecture

- **Layouts (`client/src/layouts/`):** `AppLayout.jsx` (collapsible desktop glass sidebar + mobile slide-over drawer + sticky glass header), `Sidebar.jsx`, `Header.jsx`, `AuthLayout.jsx`.
- **Reusable UI Kit (`client/src/components/ui/`):** `Button.jsx`, `Card.jsx`, `Badge.jsx` (`SeverityBadge`, `StatusBadge`, `EnvironmentBadge`), `FormControls.jsx` (`Input`, `Select`, `Textarea`), `PageHeader.jsx`, `Modal.jsx`, `ConfirmDialog.jsx`, `EmptyState.jsx`, `ErrorState.jsx`, `Skeleton.jsx`, `MotionPrimitives.jsx`.
- **Dashboard (`client/src/components/dashboard/`):** `MetricCard.jsx`, `AnalyticsCharts.jsx`, `RecentIncidentsList.jsx`.
- **Incidents (`client/src/components/incidents/`):** `IncidentFiltersBar.jsx`, `IncidentTable.jsx` (desktop table + responsive mobile cards), `Pagination.jsx`, `IncidentForm.jsx`, `WorkflowProgress.jsx`, `ResolveIncidentModal.jsx`, `ChangeAssigneeModal.jsx`.
- **Prepared M6 Service Layer (`client/src/services/`):** `api.js`, `healthService.js`, `authService.js`, `incidentService.js`, `userService.js`, `dashboardService.js` — pre-aligned with M3/M4 endpoint contracts and ready to wire in M6 without being invoked during M5.

---

## 5. Backend Alignment (M3 & M4 Rules Mirrored in UI)

1. **Single Shared Workspace (No Roles):** No Admin/Manager/Role badges or fake role guards. A **Preview Member** switcher in the sidebar allows testing creator vs. assigned developer vs. read-only member states locally.
2. **Authentication Validation Alignment (M3):** Both Login and Register enforce valid email format, minimum 8 characters, and maximum **72 UTF-8 bytes** (using `TextEncoder` in `client/src/utils/validators.js` to match M3 `bcryptjs` limits). Neither page calls the backend, generates fake JWTs, or writes tokens to `localStorage`.
3. **Incident Permissions & Lifecycle Alignment (M4):**
   - **Edit & Reassign:** Visible/unlocked only for the incident creator while status is `Open` or `Investigating`. `Resolved` and `Closed` incidents show a clear locked state on `/incidents/:id/edit`.
   - **Delete:** Visible only for the incident creator while status is `Open`, protected by `ConfirmDialog`.
   - **Status Progression:** Strict forward-only transitions (`Open -> Investigating -> Resolved -> Closed`) permitted only for the creator or assigned developer.
   - **Resolution Notes & Timestamps:** Moving from `Investigating -> Resolved` opens `ResolveIncidentModal` requiring non-empty `resolutionNotes` and records `resolvedAt`; closing records `closedAt` with no reopening option.
4. **Dashboard Metrics Alignment (M4):** `computeDashboardSummary()` produces exact M4 `/api/dashboard/summary` keys (`totalIncidents`, `openIncidents`, `investigatingIncidents`, `criticalIncidents`, `resolvedIncidents`, `closedIncidents`).

---

## 6. Responsive Design Strategy

- **Desktop (`>= 1280px`):** Full 6-column KPI grid, 2-column chart row, 6-column filter toolbar, full data table, collapsible 264px / 76px glass sidebar.
- **Tablet (`768px – 1279px`):** 3-column KPI grid (`<= 1279px`), stacked charts & details layout (`< 1024px`), slide-over mobile navigation drawer (`< 1024px`), responsive mobile incident cards (`<= 900px`).
- **Mobile (`360px – 767px`):** 2-column KPI grid (`<= 767px`) transitioning to 1-column on narrow phones (`< 400px`), stacked filter inputs, full-width donut chart + 2x2 legend grid (`<= 575px`), mobile incident cards with accessible tap actions, wrapped pagination and metadata rows, compact modal padding (`< 480px`), and zero horizontal page overflow.

---

## 7. Known M5 Boundaries & Pending M6 Work

- **No Live API Integration Yet:** Auth forms validate locally and display an M6 preview notice; incident creation, editing, assignment, status transitions, and deletion modify in-memory React preview state only and reset on reload.
- **Live Browser QA Pending Chrome Remote Debugging:** Automated headless Vitest/jsdom suites verify all pages, forms, filters, pagination, modals, and permissions, and CSS/JSX responsive rules were audited statically. Live Chrome DevTools rendering QA requires Chrome remote debugging (`DevToolsActivePort`) to be enabled on the workstation.
- **Milestone 6 Scope:** Connect `authService`, `incidentService`, `userService`, and `dashboardService` to the live Express + MongoDB Atlas API, implement real JWT authentication state and protected routes, replace mock preview fixtures with live responses, and surface real API loading/error states.
