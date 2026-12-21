import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import request from 'supertest';
import app from '../src/app.js';
import * as databaseConfig from '../src/config/database.js';
import Incident from '../src/models/Incident.js';
import User from '../src/models/User.js';
import { generateToken } from '../src/utils/generateToken.js';
import {
  buildSeededIncidents,
  DEMO_DEVELOPER_PROFILES,
  generateSecurePassword,
  parseCredentialsFile,
  runDemoSeed,
  TARGET_DATABASE_NAME,
  validateDeveloperRoster,
  validateSeedGuard,
} from '../scripts/seedDemoWorkspace.js';
import { rotateDemoPasswords, validateRotationGuard } from '../scripts/rotateDemoPasswords.js';

const TEST_JWT_SECRET = 'test-secret-key-with-sufficient-entropy-for-m6-profile-tests-123456';

describe('PATCH /api/auth/me (Current User Profile Update)', () => {
  const originalJwtSecret = process.env.JWT_SECRET;
  const originalJwtExpiresIn = process.env.JWT_EXPIRES_IN;
  const originalNodeEnv = process.env.NODE_ENV;

  let currentUser;
  let authToken;

  beforeEach(() => {
    vi.restoreAllMocks();
    process.env.JWT_SECRET = TEST_JWT_SECRET;
    process.env.JWT_EXPIRES_IN = '1h';
    process.env.NODE_ENV = 'test';

    currentUser = {
      _id: new mongoose.Types.ObjectId(),
      name: 'Atharv Harde',
      email: 'atharv@example.com',
      passwordHash: '$2b$12$hiddenbcrypthashvalue',
      tokenVersion: 0,
    };
    authToken = generateToken(currentUser._id, 0).accessToken;

    vi.spyOn(User, 'findById').mockResolvedValue(currentUser);
  });

  afterEach(() => {
    process.env.JWT_SECRET = originalJwtSecret;
    process.env.JWT_EXPIRES_IN = originalJwtExpiresIn;
    process.env.NODE_ENV = originalNodeEnv;
  });

  it('rejects unauthenticated requests with HTTP 401', async () => {
    const response = await request(app).patch('/api/auth/me').send({ name: 'New Name' });

    expect(response.status).toBe(401);
    expect(response.body.success).toBe(false);
  });

  it('updates only the authenticated user name and returns sanitized user payload', async () => {
    const updateSpy = vi.spyOn(User, 'findByIdAndUpdate').mockResolvedValue({
      ...currentUser,
      name: 'Atharv S. Harde',
      passwordResetTokenHash: 'must-not-leak',
      passwordResetExpiresAt: new Date(),
    });

    const response = await request(app)
      .patch('/api/auth/me')
      .set('Authorization', `Bearer ${authToken}`)
      .send({ name: '  Atharv S. Harde  ' });

    expect(response.status).toBe(200);
    expect(updateSpy).toHaveBeenCalledWith(
      String(currentUser._id),
      { $set: { name: 'Atharv S. Harde' } },
      { returnDocument: 'after', runValidators: true }
    );
    expect(response.body).toEqual({
      success: true,
      message: 'Profile updated successfully',
      data: {
        user: {
          id: String(currentUser._id),
          name: 'Atharv S. Harde',
          email: 'atharv@example.com',
        },
      },
    });
    const rawJson = JSON.stringify(response.body);
    expect(rawJson).not.toContain('passwordHash');
    expect(rawJson).not.toContain('passwordResetTokenHash');
    expect(rawJson).not.toContain('tokenVersion');
  });

  it('validates profile name length constraints (2–80 chars)', async () => {
    const emptyRes = await request(app)
      .patch('/api/auth/me')
      .set('Authorization', `Bearer ${authToken}`)
      .send({ name: '   ' });
    expect(emptyRes.status).toBe(400);

    const shortRes = await request(app)
      .patch('/api/auth/me')
      .set('Authorization', `Bearer ${authToken}`)
      .send({ name: 'A' });
    expect(shortRes.status).toBe(400);

    const longRes = await request(app)
      .patch('/api/auth/me')
      .set('Authorization', `Bearer ${authToken}`)
      .send({ name: 'A'.repeat(81) });
    expect(longRes.status).toBe(400);
  });

  it('rejects protected or disallowed fields (email, passwordHash, tokenVersion, role, _id)', async () => {
    const updateSpy = vi.spyOn(User, 'findByIdAndUpdate');

    for (const payload of [
      { name: 'Valid Name', email: 'hacked@example.com' },
      { name: 'Valid Name', passwordHash: 'injected-hash' },
      { name: 'Valid Name', tokenVersion: 99 },
      { name: 'Valid Name', password: 'NewPassword123' },
      { name: 'Valid Name', _id: new mongoose.Types.ObjectId().toString() },
    ]) {
      const response = await request(app)
        .patch('/api/auth/me')
        .set('Authorization', `Bearer ${authToken}`)
        .send(payload);
      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
    }

    expect(updateSpy).not.toHaveBeenCalled();
  });
});

describe('Demo Workspace Seed Safety, Idempotency & Data Integrity', () => {
  let tempDir;
  let tempCredsPath;
  const originalEnv = { ...process.env };

  beforeEach(() => {
    vi.restoreAllMocks();
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'incidentdesk-seed-test-'));
    tempCredsPath = path.join(tempDir, '.demo-credentials.txt');

    process.env.PORT = '5000';
    process.env.NODE_ENV = 'test';
    process.env.CLIENT_URL = 'http://localhost:5173';
    process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/incidentdesk_db';
    process.env.JWT_SECRET = TEST_JWT_SECRET;
    process.env.JWT_EXPIRES_IN = '1h';
  });

  afterEach(() => {
    fs.rmSync(tempDir, { recursive: true, force: true });
    process.env = { ...originalEnv };
  });

  it('enforces ALLOW_DEMO_SEED=true, NODE_ENV !== production, and exact incidentdesk_db guard', () => {
    expect(() =>
      validateSeedGuard({
        allowDemoSeed: undefined,
        databaseName: TARGET_DATABASE_NAME,
        nodeEnv: 'development',
      })
    ).toThrow(/ALLOW_DEMO_SEED=true/);

    expect(() =>
      validateSeedGuard({
        allowDemoSeed: 'false',
        databaseName: TARGET_DATABASE_NAME,
        nodeEnv: 'development',
      })
    ).toThrow(/ALLOW_DEMO_SEED=true/);

    expect(() =>
      validateSeedGuard({
        allowDemoSeed: 'true',
        databaseName: 'production_other_db',
        nodeEnv: 'development',
      })
    ).toThrow(/incidentdesk_db/);

    expect(() =>
      validateSeedGuard({
        allowDemoSeed: 'true',
        databaseName: TARGET_DATABASE_NAME,
        nodeEnv: 'production',
      })
    ).toThrow(/NODE_ENV=production/);

    expect(() =>
      validateSeedGuard({
        allowDemoSeed: 'true',
        databaseName: TARGET_DATABASE_NAME,
        nodeEnv: 'development',
      })
    ).not.toThrow();

    expect(() =>
      validateRotationGuard({
        allowRotation: 'true',
        databaseName: TARGET_DATABASE_NAME,
        nodeEnv: 'production',
      })
    ).toThrow(/NODE_ENV=production/);

    expect(() =>
      validateRotationGuard({
        allowRotation: 'false',
        databaseName: TARGET_DATABASE_NAME,
        nodeEnv: 'development',
      })
    ).toThrow(/ALLOW_DEMO_PASSWORD_ROTATION=true/);
  });

  it('validates the exact intended 8-developer roster and rejects wrong cohorts, mismatched names, or non-ASCII emails', () => {
    const validEntries = DEMO_DEVELOPER_PROFILES.map((p) => ({
      name: p.name,
      email: p.email,
      password: generateSecurePassword(),
    }));
    expect(validateDeveloperRoster(validEntries)).toHaveLength(8);

    // Rejects wrong cohort email even with 8 entries
    const wrongCohort = [...validEntries];
    wrongCohort[0] = {
      name: 'Priya Nair',
      email: 'priya.nair@example.com',
      password: generateSecurePassword(),
    };
    expect(() => validateDeveloperRoster(wrongCohort)).toThrow(/Unexpected developer email/);

    // Rejects name mismatch
    const wrongName = [...validEntries];
    wrongName[0] = { ...wrongName[0], name: 'Wrong Name' };
    expect(() => validateDeveloperRoster(wrongName)).toThrow(/name mismatch/i);

    // Rejects non-ASCII Cyrillic homoglyph email
    const cyrillicEmail = [...validEntries];
    cyrillicEmail[7] = {
      ...cyrillicEmail[7],
      email: 'neh\u0430pawar@gmail.com',
    };
    expect(() => validateDeveloperRoster(cyrillicEmail)).toThrow(/Latin ASCII/i);
  });

  it('builds 32 valid incidents with coherent M4 lifecycle timestamps and balanced developer participation', () => {
    const seededUsers = DEMO_DEVELOPER_PROFILES.map((p) => ({
      _id: new mongoose.Types.ObjectId(),
      name: p.name,
      email: p.email,
    }));
    const existingOwner = {
      _id: new mongoose.Types.ObjectId(),
      name: 'Existing Owner',
      email: 'owner@example.com',
    };

    const incidents = buildSeededIncidents({
      seededUsers,
      existingUsers: [existingOwner],
    });

    expect(incidents).toHaveLength(32);

    const validUserIds = new Set([...seededUsers, existingOwner].map((u) => String(u._id)));
    const createdCounts = new Map();
    const assignedCounts = new Map();

    for (const inc of incidents) {
      expect(validUserIds.has(String(inc.createdBy))).toBe(true);
      createdCounts.set(String(inc.createdBy), (createdCounts.get(String(inc.createdBy)) || 0) + 1);

      if (inc.assignedTo !== null) {
        expect(validUserIds.has(String(inc.assignedTo))).toBe(true);
        assignedCounts.set(
          String(inc.assignedTo),
          (assignedCounts.get(String(inc.assignedTo)) || 0) + 1
        );
      }

      if (inc.status === 'Open' || inc.status === 'Investigating') {
        expect(inc.resolvedAt).toBeNull();
        expect(inc.closedAt).toBeNull();
        expect(inc.resolutionNotes).toBe('');
      } else if (inc.status === 'Resolved') {
        expect(inc.resolvedAt).toBeInstanceOf(Date);
        expect(inc.resolvedAt.getTime()).toBeGreaterThan(inc.createdAt.getTime());
        expect(inc.closedAt).toBeNull();
        expect(inc.resolutionNotes.trim().length).toBeGreaterThan(10);
      } else if (inc.status === 'Closed') {
        expect(inc.resolvedAt).toBeInstanceOf(Date);
        expect(inc.closedAt).toBeInstanceOf(Date);
        expect(inc.resolvedAt.getTime()).toBeGreaterThan(inc.createdAt.getTime());
        expect(inc.closedAt.getTime()).toBeGreaterThan(inc.resolvedAt.getTime());
        expect(inc.resolutionNotes.trim().length).toBeGreaterThan(10);
      }
    }

    // Every new developer creates and is assigned incidents
    for (const dev of seededUsers) {
      expect(createdCounts.get(String(dev._id))).toBeGreaterThanOrEqual(2);
      expect(assignedCounts.get(String(dev._id))).toBeGreaterThanOrEqual(2);
    }
  });

  it('generates secure bcrypt-compatible passwords and parses credentials cleanly', () => {
    const pwd1 = generateSecurePassword();
    const pwd2 = generateSecurePassword();
    expect(pwd1).not.toBe(pwd2);
    expect(pwd1.length).toBeGreaterThanOrEqual(16);
    expect(Buffer.byteLength(pwd1, 'utf8')).toBeLessThanOrEqual(72);

    const parsed = parseCredentialsFile(
      '# comment\nAtharv Jadhav | ATHARVJADHAV@GMAIL.COM | SecretPass123\n'
    );
    expect(parsed).toEqual([
      { name: 'Atharv Jadhav', email: 'atharvjadhav@gmail.com', password: 'SecretPass123' },
    ]);
  });

  it('runs idempotently without duplicating users/incidents or modifying existing accounts and hashes passwords with bcrypt', async () => {
    const existingOwner = {
      _id: new mongoose.Types.ObjectId(),
      name: 'Original Owner',
      email: 'original@example.com',
      passwordHash: '$2b$12$existingvalidbcrypthash12345678901234567890123456789012',
      createdAt: new Date('2026-12-01T00:00:00.000Z'),
    };
    const usersStore = [existingOwner];
    const incidentsStore = [];

    vi.spyOn(databaseConfig, 'connectDatabase').mockResolvedValue({});
    vi.spyOn(databaseConfig, 'disconnectDatabase').mockResolvedValue(undefined);
    const originalDb = mongoose.connection.db;
    mongoose.connection.db = { databaseName: TARGET_DATABASE_NAME };

    try {
      vi.spyOn(User, 'countDocuments').mockImplementation(async () => usersStore.length);
      vi.spyOn(Incident, 'countDocuments').mockImplementation(async () => incidentsStore.length);

      vi.spyOn(User, 'find').mockImplementation((query = {}) => {
        const excluded = query?.email?.$nin || [];
        const results = usersStore.filter((u) => !excluded.includes(u.email));
        const chain = {
          sort: () => chain,
          select: () => chain,
          lean: async () => results,
        };
        return chain;
      });

      vi.spyOn(User, 'findOne').mockImplementation((query) => {
        const match = usersStore.find((u) => u.email === query.email) || null;
        return {
          select: async () => match,
        };
      });

      vi.spyOn(User, 'create').mockImplementation(async (doc) => {
        const created = {
          _id: new mongoose.Types.ObjectId(),
          ...doc,
          createdAt: new Date(),
        };
        usersStore.push(created);
        return created;
      });

      vi.spyOn(Incident, 'exists').mockImplementation(async (query) => {
        const found = incidentsStore.find((inc) => String(inc._id) === String(query._id));
        return found ? { _id: found._id } : null;
      });

      vi.spyOn(Incident.prototype, 'save').mockImplementation(async function mockSave() {
        incidentsStore.push(this.toObject());
        return this;
      });

      vi.spyOn(Incident, 'find').mockImplementation(() => ({
        lean: async () => incidentsStore,
      }));

      // Run 1: generates credentials file + creates 8 users & 32 incidents
      const run1 = await runDemoSeed({
        allowDemoSeed: 'true',
        credentialsPath: tempCredsPath,
      });

      expect(run1.generatedNewFile).toBe(true);
      expect(run1.createdUsersCount).toBe(8);
      expect(run1.createdIncidentsCount).toBe(32);
      expect(usersStore).toHaveLength(9);
      expect(incidentsStore).toHaveLength(32);

      // Verify generated passwords match bcrypt hashes stored on created users
      const generatedCreds = parseCredentialsFile(fs.readFileSync(tempCredsPath, 'utf8'));
      expect(generatedCreds).toHaveLength(8);
      const firstSeeded = usersStore.find((u) => u.email === generatedCreds[0].email);
      expect(firstSeeded.passwordHash).toMatch(/^\$2[ab]\$12\$/);
      expect(firstSeeded.passwordHash).not.toBe(generatedCreds[0].password);
      expect(await bcrypt.compare(generatedCreds[0].password, firstSeeded.passwordHash)).toBe(true);

      // Run 2: idempotent, creates 0 new users and 0 new incidents, preserves existing owner
      const run2 = await runDemoSeed({
        allowDemoSeed: 'true',
        credentialsPath: tempCredsPath,
      });

      expect(run2.createdUsersCount).toBe(0);
      expect(run2.skippedUsersCount).toBe(8);
      expect(run2.createdIncidentsCount).toBe(0);
      expect(run2.skippedIncidentsCount).toBe(32);
      expect(usersStore[0].passwordHash).toBe(existingOwner.passwordHash);
      expect(usersStore[0].name).toBe('Original Owner');
    } finally {
      mongoose.connection.db = originalDb;
    }
  }, 20000);

  it('rotates passwords for only the 8 intended demo accounts, increments tokenVersion, rejects old passwords, and preserves original accounts', async () => {
    const originalOwner = {
      _id: new mongoose.Types.ObjectId(),
      name: 'Atharv Harde',
      email: 'atharvharde4@gmail.com',
      passwordHash: '$2b$12$originalownervalidhash123456789012345678901234567890123',
      tokenVersion: 0,
      updatedAt: new Date('2026-12-01T00:00:00.000Z'),
    };
    const oldDemoPassword = 'OldExposedPassword123';
    const oldDemoHash = await bcrypt.hash(oldDemoPassword, 12);

    const demoAccounts = DEMO_DEVELOPER_PROFILES.map((profile) => ({
      _id: new mongoose.Types.ObjectId(),
      name: profile.name,
      email: profile.email,
      passwordHash: oldDemoHash,
      passwordResetTokenHash: 'stale-reset-hash',
      passwordResetExpiresAt: new Date(),
      tokenVersion: 0,
      updatedAt: new Date('2026-12-10T00:00:00.000Z'),
    }));

    const usersStore = [originalOwner, ...demoAccounts];

    vi.spyOn(databaseConfig, 'connectDatabase').mockResolvedValue({});
    vi.spyOn(databaseConfig, 'disconnectDatabase').mockResolvedValue(undefined);
    const originalDb = mongoose.connection.db;
    mongoose.connection.db = { databaseName: TARGET_DATABASE_NAME };

    try {
      vi.spyOn(Incident, 'countDocuments').mockResolvedValue(34);
      vi.spyOn(User, 'find').mockImplementation((query = {}) => {
        const excluded = query?.email?.$nin || [];
        const results = usersStore.filter((u) => !excluded.includes(u.email));
        const chain = {
          select: () => chain,
          sort: () => chain,
          lean: async () => results,
        };
        return chain;
      });
      vi.spyOn(User, 'findOne').mockImplementation((query) => {
        const found = usersStore.find((u) => u.email === query.email) || null;
        return { select: async () => found };
      });
      vi.spyOn(User, 'findOneAndUpdate').mockImplementation((filter, update) => {
        const found = usersStore.find(
          (u) => String(u._id) === String(filter._id) && u.email === filter.email
        );
        if (!found) return { select: async () => null };
        Object.assign(found, update.$set);
        if (update.$inc?.tokenVersion) {
          found.tokenVersion += update.$inc.tokenVersion;
        }
        return { select: async () => ({ ...found }) };
      });

      const summary = await rotateDemoPasswords({
        allowRotation: 'true',
        nodeEnv: 'development',
        credentialsPath: tempCredsPath,
      });

      expect(summary.rotatedCount).toBe(8);
      expect(summary.originalUsersPreserved).toEqual([
        { name: 'Atharv Harde', email: 'atharvharde4@gmail.com' },
      ]);
      expect(originalOwner.passwordHash).toBe(
        '$2b$12$originalownervalidhash123456789012345678901234567890123'
      );
      expect(originalOwner.tokenVersion).toBe(0);

      const rotatedCreds = parseCredentialsFile(fs.readFileSync(tempCredsPath, 'utf8'));
      expect(validateDeveloperRoster(rotatedCreds)).toHaveLength(8);

      // Summary never leaks any rotated password
      const summaryJson = JSON.stringify(summary);
      for (const cred of rotatedCreds) {
        expect(summaryJson).not.toContain(cred.password);
        const doc = usersStore.find((u) => u.email === cred.email);
        expect(doc.tokenVersion).toBe(1);
        expect(doc.passwordResetTokenHash).toBeNull();
        expect(doc.passwordResetExpiresAt).toBeNull();
        expect(await bcrypt.compare(oldDemoPassword, doc.passwordHash)).toBe(false);
        expect(await bcrypt.compare(cred.password, doc.passwordHash)).toBe(true);
      }
    } finally {
      mongoose.connection.db = originalDb;
    }
  }, 20000);
});
