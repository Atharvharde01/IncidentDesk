import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { validateEnv } from '../src/config/env.js';
import { connectDatabase, disconnectDatabase } from '../src/config/database.js';
import Incident from '../src/models/Incident.js';
import User from '../src/models/User.js';
import { BCRYPT_SALT_ROUNDS } from '../src/services/authService.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const TARGET_DATABASE_NAME = 'incidentdesk_db';
export const DEFAULT_CREDENTIALS_PATH = path.resolve(__dirname, '../.demo-credentials.txt');

export const DEMO_DEVELOPER_PROFILES = Object.freeze([
  { name: 'Atharv Jadhav', email: 'atharvjadhav@gmail.com' },
  { name: 'Rohan Patil', email: 'rohanpatil@gmail.com' },
  { name: 'Aditya Sharma', email: 'adityasharma@gmail.com' },
  { name: 'Rahul Deshmukh', email: 'rahuldeshmukh@gmail.com' },
  { name: 'Sneha Kulkarni', email: 'snehakulkarni@gmail.com' },
  { name: 'Priya Joshi', email: 'priyajoshi@gmail.com' },
  { name: 'Omkar Shinde', email: 'omkarshinde@gmail.com' },
  { name: 'Neha Pawar', email: 'nehapawar@gmail.com' },
]);

export const generateSecurePassword = () => crypto.randomBytes(24).toString('base64url');

const ASCII_EMAIL_REGEX = /^[\x21-\x7E]+@[\x21-\x7E]+\.[\x21-\x7E]+$/;

export const validateDeveloperRoster = (entries) => {
  if (!Array.isArray(entries) || entries.length !== DEMO_DEVELOPER_PROFILES.length) {
    throw new Error(
      `Expected exactly ${DEMO_DEVELOPER_PROFILES.length} intended developer entries, found ${Array.isArray(entries) ? entries.length : 0}`
    );
  }

  const expectedByEmail = new Map(
    DEMO_DEVELOPER_PROFILES.map((profile) => [profile.email.toLowerCase(), profile.name])
  );
  const seenEmails = new Set();

  for (const entry of entries) {
    const email = typeof entry.email === 'string' ? entry.email.trim().toLowerCase() : '';
    const name = typeof entry.name === 'string' ? entry.name.trim() : '';

    if (!ASCII_EMAIL_REGEX.test(email)) {
      throw new Error(`Developer email must use valid Latin ASCII characters: ${email}`);
    }
    if (seenEmails.has(email)) {
      throw new Error(`Duplicate developer email detected in credentials file: ${email}`);
    }
    if (!expectedByEmail.has(email)) {
      throw new Error(`Unexpected developer email in credentials file: ${email}`);
    }
    if (expectedByEmail.get(email) !== name) {
      throw new Error(
        `Developer name mismatch for ${email}: expected "${expectedByEmail.get(email)}", found "${name}"`
      );
    }
    seenEmails.add(email);
  }

  return entries;
};

export const parseCredentialsFile = (content) => {
  const entries = [];
  const lines = String(content || '').split(/\r?\n/);

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) {
      continue;
    }
    const parts = line.split('|').map((part) => part.trim());
    if (parts.length !== 3 || !parts[0] || !parts[1] || !parts[2]) {
      throw new Error('Malformed entry in local demo credentials file');
    }

    const [name, email, password] = parts;
    if (password.length < 8 || Buffer.byteLength(password, 'utf8') > 72) {
      throw new Error(`Password policy violation in local credentials file for ${email}`);
    }

    entries.push({
      name,
      email: email.toLowerCase(),
      password,
    });
  }

  return entries;
};

const loadOrGenerateDeveloperCredentials = (credentialsPath = DEFAULT_CREDENTIALS_PATH) => {
  if (fs.existsSync(credentialsPath)) {
    const raw = fs.readFileSync(credentialsPath, 'utf8');
    const parsed = parseCredentialsFile(raw);
    validateDeveloperRoster(parsed);
    return { entries: parsed, generatedNewFile: false };
  }

  const generated = DEMO_DEVELOPER_PROFILES.map((profile) => ({
    name: profile.name,
    email: profile.email.toLowerCase(),
    password: generateSecurePassword(),
  }));

  const fileContent = [
    '# IncidentDesk Local Demo Developer Credentials (PRIVATE - GITIGNORED)',
    '# Format: Name | Email | Password',
    ...generated.map((entry) => `${entry.name} | ${entry.email} | ${entry.password}`),
    '',
  ].join('\n');

  fs.writeFileSync(credentialsPath, fileContent, { encoding: 'utf8', mode: 0o600 });
  return { entries: generated, generatedNewFile: true };
};

export const validateSeedGuard = ({
  allowDemoSeed,
  databaseName,
  nodeEnv = process.env.NODE_ENV,
}) => {
  if (
    String(nodeEnv || '')
      .trim()
      .toLowerCase() === 'production'
  ) {
    throw new Error('Demo seed aborted: seeding is strictly disabled when NODE_ENV=production.');
  }

  if (String(allowDemoSeed).trim().toLowerCase() !== 'true') {
    throw new Error(
      'Demo seed aborted: explicit ALLOW_DEMO_SEED=true environment flag is required.'
    );
  }

  if (databaseName !== TARGET_DATABASE_NAME) {
    throw new Error(
      `Demo seed aborted: target database must be "${TARGET_DATABASE_NAME}", found "${databaseName || 'unknown'}".`
    );
  }
};

// 32 realistic, distinct incident scenarios:
// Statuses: 8 Open, 8 Investigating, 8 Resolved, 8 Closed
// Severities: 8 Critical, 8 High, 8 Medium, 8 Low
// Environments: 16 Production, 10 Staging, 6 Development
// creatorIdx / assigneeIdx map into [dev0..dev7, existingUser0, ...] (null = Unassigned)
export const DEMO_INCIDENT_SPECS = Object.freeze([
  // --- OPEN (8) ---
  {
    id: '676700000000000000000101',
    title: 'Payment API returning HTTP 500 during checkout capture',
    description:
      'Production card capture requests fail intermittently with HTTP 500 after gateway timeout tuning. Checkout completion rate dropped by 14% across EU merchant accounts.',
    affectedService: 'Payment Service',
    environment: 'Production',
    severity: 'Critical',
    status: 'Open',
    creatorIdx: 0,
    assigneeIdx: 1,
    daysAgo: 1,
  },
  {
    id: '676700000000000000000102',
    title: 'Database connection pool exhaustion under morning report burst',
    description:
      'Primary application workers hit max pool size limits between 09:00 and 09:20 UTC when scheduled enterprise exports overlap with peak user sign-ins.',
    affectedService: 'Database Service',
    environment: 'Production',
    severity: 'Critical',
    status: 'Open',
    creatorIdx: 8,
    assigneeIdx: 2,
    daysAgo: 1,
  },
  {
    id: '676700000000000000000103',
    title: 'Webhook delivery worker retry backlog exceeding 15,000 events',
    description:
      'Outbound incident webhook deliveries are queuing behind an unreachable third-party endpoint without per-destination circuit breaking.',
    affectedService: 'Notification Service',
    environment: 'Production',
    severity: 'High',
    status: 'Open',
    creatorIdx: 1,
    assigneeIdx: 3,
    daysAgo: 2,
  },
  {
    id: '676700000000000000000104',
    title: 'Failed payment reconciliation mismatch on partial refunds',
    description:
      'Nightly ledger reconciliation flagged 23 partial refund entries where settled tax rounding differed by one cent from gateway settlement reports.',
    affectedService: 'Billing Service',
    environment: 'Production',
    severity: 'High',
    status: 'Open',
    creatorIdx: 2,
    assigneeIdx: 4,
    daysAgo: 2,
  },
  {
    id: '676700000000000000000105',
    title: 'OAuth callback returning malformed state error on staging',
    description:
      'Staging reverse proxy rewrite strips encoded query fragments during SSO redirect, preventing QA engineers from completing federated login tests.',
    affectedService: 'Authentication Service',
    environment: 'Staging',
    severity: 'Medium',
    status: 'Open',
    creatorIdx: 3,
    assigneeIdx: null,
    daysAgo: 3,
  },
  {
    id: '676700000000000000000106',
    title: 'Search indexing delay leaving new records unsearchable for 90s',
    description:
      'Asynchronous search indexer batches lag behind document writes during staging load replays, causing stale keyword lookup results.',
    affectedService: 'Search Service',
    environment: 'Staging',
    severity: 'Medium',
    status: 'Open',
    creatorIdx: 4,
    assigneeIdx: 5,
    daysAgo: 3,
  },
  {
    id: '676700000000000000000107',
    title: 'Invoice PDF rendering misaligned currency totals table',
    description:
      'Line-item totals wrap onto two lines on PDF exports when unit amounts exceed five digits in German locale formatting.',
    affectedService: 'Reporting Service',
    environment: 'Staging',
    severity: 'Low',
    status: 'Open',
    creatorIdx: 5,
    assigneeIdx: 6,
    daysAgo: 4,
  },
  {
    id: '676700000000000000000108',
    title: 'Development seed fixture skips timezone label on email preview',
    description:
      'Local email template preview renders raw UTC offset instead of formatted zone abbreviation when running against development environment.',
    affectedService: 'Notification Service',
    environment: 'Development',
    severity: 'Low',
    status: 'Open',
    creatorIdx: 6,
    assigneeIdx: null,
    daysAgo: 4,
  },

  // --- INVESTIGATING (8) ---
  {
    id: '676700000000000000000109',
    title: 'MongoDB read replica latency spike above 3.4 seconds',
    description:
      'Read queries routed to secondary analytics replicas spiked after index rebuilds began on the primary shard, slowing incident list pagination.',
    affectedService: 'Database Service',
    environment: 'Production',
    severity: 'Critical',
    status: 'Investigating',
    creatorIdx: 7,
    assigneeIdx: 0,
    daysAgo: 2,
  },
  {
    id: '676700000000000000000110',
    title: 'API gateway 502 errors during rolling container deployment',
    description:
      'Zero-downtime deploy probes return brief HTTP 502 bursts for 8–12 seconds while draining in-flight HTTP keep-alive connections.',
    affectedService: 'API Gateway',
    environment: 'Production',
    severity: 'Critical',
    status: 'Investigating',
    creatorIdx: 0,
    assigneeIdx: 7,
    daysAgo: 3,
  },
  {
    id: '676700000000000000000111',
    title: 'Email notification delivery failure to corporate Exchange relays',
    description:
      'Outbound alert emails receive temporary 451 greylisting rejections from two enterprise mail relays due to missing reverse DNS alignment.',
    affectedService: 'Notification Service',
    environment: 'Production',
    severity: 'High',
    status: 'Investigating',
    creatorIdx: 1,
    assigneeIdx: 8,
    daysAgo: 4,
  },
  {
    id: '676700000000000000000112',
    title: 'Inventory synchronization delay across regional warehouse feeds',
    description:
      'Stock reservation webhooks from APAC fulfillment nodes are arriving 6 minutes behind ledger commits, triggering occasional oversell warnings.',
    affectedService: 'Inventory Service',
    environment: 'Production',
    severity: 'High',
    status: 'Investigating',
    creatorIdx: 2,
    assigneeIdx: 6,
    daysAgo: 5,
  },
  {
    id: '676700000000000000000113',
    title: 'Cache invalidation delay serving stale incident counts for 45s',
    description:
      'Edge cache keys for dashboard summary queries do not purge promptly after bulk status transitions in staging stress tests.',
    affectedService: 'Cache Service',
    environment: 'Staging',
    severity: 'Medium',
    status: 'Investigating',
    creatorIdx: 3,
    assigneeIdx: 7,
    daysAgo: 5,
  },
  {
    id: '676700000000000000000114',
    title: 'Report export timeout on CSV downloads exceeding 50,000 rows',
    description:
      'Synchronous CSV serialization hits the 30-second reverse proxy timeout when exporting full annual audit logs.',
    affectedService: 'Reporting Service',
    environment: 'Staging',
    severity: 'Medium',
    status: 'Investigating',
    creatorIdx: 4,
    assigneeIdx: 0,
    daysAgo: 6,
  },
  {
    id: '676700000000000000000115',
    title: 'Session expiry warning modal appearing twice after sleep wake',
    description:
      'Resuming a laptop after idle suspension triggers overlapping session expiry checks in development builds.',
    affectedService: 'Web Client',
    environment: 'Development',
    severity: 'Low',
    status: 'Investigating',
    creatorIdx: 5,
    assigneeIdx: 1,
    daysAgo: 6,
  },
  {
    id: '676700000000000000000116',
    title: 'Pagination dropdown width jitter on long assignee filter names',
    description:
      'Filter controls shift slightly in development preview when developer display names exceed 28 characters on narrow tablet viewports.',
    affectedService: 'Web Client',
    environment: 'Development',
    severity: 'Low',
    status: 'Investigating',
    creatorIdx: 6,
    assigneeIdx: 2,
    daysAgo: 7,
  },

  // --- RESOLVED (8) ---
  {
    id: '676700000000000000000117',
    title: 'Checkout webhook signature verification rejecting valid retries',
    description:
      'Raw request body parsing middleware modified trailing whitespace before HMAC verification, causing payment provider webhooks to fail with HTTP 401.',
    affectedService: 'Payment Service',
    environment: 'Production',
    severity: 'Critical',
    status: 'Resolved',
    creatorIdx: 7,
    assigneeIdx: 3,
    daysAgo: 8,
    resolveHours: 4,
    resolutionNotes:
      'Preserved raw Buffer payload prior to JSON body parsing for webhook routes and verified signature checks across live retry payloads.',
  },
  {
    id: '676700000000000000000118',
    title: 'Authentication token issuer mismatch after config rotation',
    description:
      'One API replica booted with a stale environment variable cache, causing intermittent HTTP 401 responses on protected incident queries.',
    affectedService: 'Authentication Service',
    environment: 'Production',
    severity: 'Critical',
    status: 'Resolved',
    creatorIdx: 8,
    assigneeIdx: 4,
    daysAgo: 9,
    resolveHours: 2,
    resolutionNotes:
      'Rotated affected instance with validated startup environment config and added startup assertions for JWT signing parameters.',
  },
  {
    id: '676700000000000000000119',
    title: 'API response latency increase on filtered incident search queries',
    description:
      'P95 latency on GET /api/incidents grew from 95ms to 1.8s when combining status, severity, and keyword search filters.',
    affectedService: 'Incident API',
    environment: 'Production',
    severity: 'High',
    status: 'Resolved',
    creatorIdx: 0,
    assigneeIdx: 5,
    daysAgo: 10,
    resolveHours: 6,
    resolutionNotes:
      'Confirmed compound index { status: 1, severity: 1, createdAt: -1 } utilization via explain plans and trimmed unnecessary field projections.',
  },
  {
    id: '676700000000000000000120',
    title: 'Login endpoint rate limiter blocking valid requests behind office NAT',
    description:
      'Concurrent QA sign-in verification from a shared corporate NAT gateway triggered HTTP 429 limits during release smoke testing.',
    affectedService: 'Authentication Service',
    environment: 'Staging',
    severity: 'High',
    status: 'Resolved',
    creatorIdx: 1,
    assigneeIdx: 6,
    daysAgo: 11,
    resolveHours: 5,
    resolutionNotes:
      'Documented staging per-IP burst windows, enabled standard RateLimit-* headers, and coordinated distributed QA test credentials.',
  },
  {
    id: '676700000000000000000121',
    title: 'User profile image upload failure for PNG assets larger than 4MB',
    description:
      'Reverse proxy body limit rejected valid 5MB PNG uploads with HTTP 413 prior to reaching application validation middleware.',
    affectedService: 'User Management Service',
    environment: 'Production',
    severity: 'Medium',
    status: 'Resolved',
    creatorIdx: 2,
    assigneeIdx: 7,
    daysAgo: 11,
    resolveHours: 3,
    resolutionNotes:
      'Increased ingress max body threshold to 10MB and aligned client-side file size validation messaging.',
  },
  {
    id: '676700000000000000000122',
    title: 'Session expiry handling leaving stale toast alerts on reconnect',
    description:
      'After an idle token expired, multiple concurrent background requests queued duplicate session-expired error toasts.',
    affectedService: 'Web Client',
    environment: 'Staging',
    severity: 'Medium',
    status: 'Resolved',
    creatorIdx: 3,
    assigneeIdx: 8,
    daysAgo: 12,
    resolveHours: 4,
    resolutionNotes:
      'Deduplicated unauthorized handler notification inside AuthContext so only one session-expired alert displays per expiry event.',
  },
  {
    id: '676700000000000000000123',
    title: 'Audit export CSV truncating multiline incident descriptions',
    description:
      'Embedded line breaks in incident descriptions shifted trailing CSV columns in spreadsheet imports.',
    affectedService: 'Reporting Service',
    environment: 'Development',
    severity: 'Low',
    status: 'Resolved',
    creatorIdx: 4,
    assigneeIdx: 1,
    daysAgo: 13,
    resolveHours: 3,
    resolutionNotes:
      'Applied strict RFC 4180 field quoting and double-quote escaping across all CSV export columns with regression tests.',
  },
  {
    id: '676700000000000000000124',
    title: 'Dark focus outline clipped inside scrollable filter dropdown',
    description:
      'Keyboard focus ring on status dropdown clipped by 1px along the bottom border in Chrome development builds.',
    affectedService: 'Web Client',
    environment: 'Development',
    severity: 'Low',
    status: 'Resolved',
    creatorIdx: 5,
    assigneeIdx: 2,
    daysAgo: 13,
    resolveHours: 2,
    resolutionNotes:
      'Adjusted filter toolbar vertical padding and switched to box-shadow focus rings so outlines remain unobstructed.',
  },

  // --- CLOSED (8) ---
  {
    id: '676700000000000000000125',
    title: 'Primary checkout worker deadlocked on concurrent refund batch',
    description:
      'Simultaneous refund callbacks locked overlapping merchant ledger rows, halting settlement worker throughput for 18 minutes.',
    affectedService: 'Payment Service',
    environment: 'Production',
    severity: 'Critical',
    status: 'Closed',
    creatorIdx: 6,
    assigneeIdx: 0,
    daysAgo: 15,
    resolveHours: 3,
    closeHours: 8,
    resolutionNotes:
      'Enforced deterministic lock acquisition order by merchant account ID and added idempotency keys for duplicate refund webhooks.',
  },
  {
    id: '676700000000000000000126',
    title: 'TLS certificate expiry halting outbound notification relay',
    description:
      'Automated certificate renewal failed on the internal SMTP relay node, pausing alert delivery until manual renewal completed.',
    affectedService: 'Notification Service',
    environment: 'Production',
    severity: 'Critical',
    status: 'Closed',
    creatorIdx: 7,
    assigneeIdx: 4,
    daysAgo: 16,
    resolveHours: 2,
    closeHours: 6,
    resolutionNotes:
      'Renewed relay TLS certificate, verified STARTTLS handshake, and added 14-day certificate expiry monitoring checks.',
  },
  {
    id: '676700000000000000000127',
    title: 'Elevated MongoDB Atlas CPU usage during unindexed creator lookup',
    description:
      'Filtering workspace incidents by createdBy triggered collection scans on historical test data prior to compound index deployment.',
    affectedService: 'Database Service',
    environment: 'Production',
    severity: 'High',
    status: 'Closed',
    creatorIdx: 0,
    assigneeIdx: 3,
    daysAgo: 17,
    resolveHours: 4,
    closeHours: 10,
    resolutionNotes:
      'Built { createdBy: 1, createdAt: -1 } index online and verified Atlas CPU utilization returned to baseline under 18%.',
  },
  {
    id: '676700000000000000000128',
    title: 'Order invoice attachments missing from billing confirmation emails',
    description:
      'Temporary object storage presigned URLs expired before asynchronous mail workers fetched PDF invoice attachments.',
    affectedService: 'Billing Service',
    environment: 'Production',
    severity: 'High',
    status: 'Closed',
    creatorIdx: 1,
    assigneeIdx: 5,
    daysAgo: 18,
    resolveHours: 5,
    closeHours: 14,
    resolutionNotes:
      'Extended presigned attachment fetch TTL to 15 minutes and added worker retry handling on transient storage fetch errors.',
  },
  {
    id: '676700000000000000000129',
    title: 'Staging Redis cache eviction dropping active rate-limit counters early',
    description:
      'Volatile-LRU memory limit in staging evicted rate-limit buckets under heavy synthetic load tests.',
    affectedService: 'Cache Service',
    environment: 'Staging',
    severity: 'Medium',
    status: 'Closed',
    creatorIdx: 2,
    assigneeIdx: 6,
    daysAgo: 19,
    resolveHours: 4,
    closeHours: 12,
    resolutionNotes:
      'Isolated staging cache namespace memory budget and verified eviction policy preserves operational keys.',
  },
  {
    id: '676700000000000000000130',
    title: 'Password reset link returning 400 when trailing slash set in CLIENT_URL',
    description:
      'Concatenating CLIENT_URL with a trailing slash produced double-slash URLs in staging password recovery emails.',
    affectedService: 'Authentication Service',
    environment: 'Staging',
    severity: 'Medium',
    status: 'Closed',
    creatorIdx: 3,
    assigneeIdx: 7,
    daysAgo: 19,
    resolveHours: 2,
    closeHours: 9,
    resolutionNotes:
      'Normalized configured CLIENT_URL by stripping trailing slashes prior to constructing /reset-password links.',
  },
  {
    id: '676700000000000000000131',
    title: 'Daily digest scheduler skipping half-hour timezone offset',
    description:
      'UTC+5:30 workspaces received morning summary digests 30 minutes late due to integer hour truncation.',
    affectedService: 'Notification Service',
    environment: 'Staging',
    severity: 'Low',
    status: 'Closed',
    creatorIdx: 4,
    assigneeIdx: 0,
    daysAgo: 20,
    resolveHours: 3,
    closeHours: 11,
    resolutionNotes:
      'Updated scheduler offset calculation to use full minute precision and added UTC+5:30 unit coverage.',
  },
  {
    id: '676700000000000000000132',
    title: 'Console warning on invalid ObjectId filter query in dev toolbar',
    description:
      'Pasting a partial ID into the incident detail URL logged an unhandled promise rejection in local development builds.',
    affectedService: 'Web Client',
    environment: 'Development',
    severity: 'Low',
    status: 'Closed',
    creatorIdx: 5,
    assigneeIdx: 1,
    daysAgo: 21,
    resolveHours: 2,
    closeHours: 7,
    resolutionNotes:
      'Handled HTTP 400 invalid ObjectId responses gracefully inside IncidentDetailsPage by rendering the Not Found recovery state.',
  },
]);

export const buildSeededIncidents = ({
  seededUsers,
  existingUsers = [],
  referenceNow = new Date(),
}) => {
  if (!Array.isArray(seededUsers) || seededUsers.length < 8) {
    throw new Error('At least 8 seeded developer accounts are required to build demo incidents.');
  }

  const fallbackExisting = existingUsers[0] || seededUsers[0];
  const participantPool = [...seededUsers.slice(0, 8), fallbackExisting];
  const baseMs = referenceNow.getTime();
  const HOUR_MS = 60 * 60 * 1000;
  const DAY_MS = 24 * HOUR_MS;

  return DEMO_INCIDENT_SPECS.map((spec, index) => {
    const creator = participantPool[spec.creatorIdx % participantPool.length];
    const assignee =
      spec.assigneeIdx === null ? null : participantPool[spec.assigneeIdx % participantPool.length];

    const createdAt = new Date(baseMs - spec.daysAgo * DAY_MS - index * 17 * 60 * 1000);
    let resolvedAt = null;
    let closedAt = null;
    let updatedAt = createdAt;
    let resolutionNotes = '';

    if (spec.status === 'Investigating') {
      updatedAt = new Date(createdAt.getTime() + 90 * 60 * 1000);
    } else if (spec.status === 'Resolved') {
      resolvedAt = new Date(createdAt.getTime() + (spec.resolveHours || 4) * HOUR_MS);
      updatedAt = resolvedAt;
      resolutionNotes = spec.resolutionNotes;
    } else if (spec.status === 'Closed') {
      resolvedAt = new Date(createdAt.getTime() + (spec.resolveHours || 3) * HOUR_MS);
      closedAt = new Date(resolvedAt.getTime() + (spec.closeHours || 8) * HOUR_MS);
      updatedAt = closedAt;
      resolutionNotes = spec.resolutionNotes;
    }

    return {
      _id: new mongoose.Types.ObjectId(spec.id),
      title: spec.title,
      description: spec.description,
      affectedService: spec.affectedService,
      environment: spec.environment,
      severity: spec.severity,
      status: spec.status,
      assignedTo: assignee ? assignee._id : null,
      createdBy: creator._id,
      resolutionNotes,
      resolvedAt,
      closedAt,
      createdAt,
      updatedAt,
    };
  });
};

export const runDemoSeed = async ({
  allowDemoSeed = process.env.ALLOW_DEMO_SEED,
  nodeEnv = process.env.NODE_ENV,
  credentialsPath = DEFAULT_CREDENTIALS_PATH,
} = {}) => {
  validateSeedGuard({ allowDemoSeed, databaseName: TARGET_DATABASE_NAME, nodeEnv });
  validateEnv();

  await connectDatabase();

  try {
    const databaseName = mongoose.connection.db.databaseName;
    validateSeedGuard({ allowDemoSeed, databaseName, nodeEnv });

    const { entries: developerEntries, generatedNewFile } =
      loadOrGenerateDeveloperCredentials(credentialsPath);

    const beforeUserCount = await User.countDocuments();
    const beforeIncidentCount = await Incident.countDocuments();

    const targetEmailSet = new Set(developerEntries.map((entry) => entry.email));
    const existingUsers = await User.find({ email: { $nin: Array.from(targetEmailSet) } })
      .sort({ createdAt: 1 })
      .lean();

    const seededUsers = [];
    let createdUsersCount = 0;
    let skippedUsersCount = 0;

    for (const dev of developerEntries) {
      const existing = await User.findOne({ email: dev.email }).select('+passwordHash');
      if (existing) {
        skippedUsersCount += 1;
        seededUsers.push(existing);
        continue;
      }

      const passwordHash = await bcrypt.hash(dev.password, BCRYPT_SALT_ROUNDS);
      const created = await User.create({
        name: dev.name,
        email: dev.email,
        passwordHash,
      });
      createdUsersCount += 1;
      seededUsers.push(created);
    }

    const incidentsToSeed = buildSeededIncidents({
      seededUsers,
      existingUsers,
    });

    let createdIncidentsCount = 0;
    let skippedIncidentsCount = 0;

    for (const incidentPayload of incidentsToSeed) {
      const exists = await Incident.exists({ _id: incidentPayload._id });
      if (exists) {
        skippedIncidentsCount += 1;
        continue;
      }

      const incidentDoc = new Incident(incidentPayload);
      await incidentDoc.validate();
      await incidentDoc.save({ timestamps: false });
      createdIncidentsCount += 1;
    }

    const afterUserCount = await User.countDocuments();
    const afterIncidentCount = await Incident.countDocuments();

    // Post-seed integrity verification
    const allUsers = await User.find({}).select('+passwordHash').lean();
    const validUserIds = new Set(allUsers.map((u) => String(u._id)));

    const invalidHashes = allUsers.filter(
      (u) => typeof u.passwordHash !== 'string' || !/^\$2[ab]\$12\$/.test(u.passwordHash)
    );
    if (invalidHashes.length > 0) {
      throw new Error('Post-seed verification failed: detected non-bcrypt password hash.');
    }

    const allIncidents = await Incident.find({}).lean();
    for (const inc of allIncidents) {
      if (!validUserIds.has(String(inc.createdBy))) {
        throw new Error(`Post-seed verification failed: orphan createdBy on incident ${inc._id}`);
      }
      if (inc.assignedTo !== null && !validUserIds.has(String(inc.assignedTo))) {
        throw new Error(`Post-seed verification failed: orphan assignedTo on incident ${inc._id}`);
      }
    }

    return {
      databaseName,
      generatedNewFile,
      beforeUserCount,
      afterUserCount,
      createdUsersCount,
      skippedUsersCount,
      beforeIncidentCount,
      afterIncidentCount,
      createdIncidentsCount,
      skippedIncidentsCount,
    };
  } finally {
    await disconnectDatabase();
  }
};

const isDirectExecution =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);

if (isDirectExecution) {
  runDemoSeed()
    .then((summary) => {
      console.log('IncidentDesk demo workspace seed completed safely:');
      console.log(JSON.stringify(summary, null, 2));
      process.exit(0);
    })
    .catch((error) => {
      console.error(`Demo seed failed: ${error.message}`);
      process.exit(1);
    });
}
