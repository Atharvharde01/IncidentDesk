import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import request from 'supertest';
import app from '../src/app.js';
import User from '../src/models/User.js';
import { resetAuthRateLimiters } from '../src/routes/authRoutes.js';
import {
  FORGOT_PASSWORD_GENERIC_MESSAGE,
  hashResetToken,
  requestPasswordReset,
  RESET_TOKEN_TTL_MS,
} from '../src/services/authService.js';
import {
  RESEND_API_URL,
  resetMailTransport,
  sendPasswordResetEmail,
  setMailFetch,
  setMailTimeoutMs,
  setMailTransport,
} from '../src/services/mailService.js';
import { JWT_ALGORITHM, JWT_AUDIENCE, JWT_ISSUER } from '../src/utils/generateToken.js';

const TEST_JWT_SECRET = 'test-secret-key-with-sufficient-entropy-for-m6-reset-testing-123456';

const extractResetTokenFromEmail = (mailPayload) => {
  const match = /\/reset-password\?token=([0-9a-f]{64})/i.exec(mailPayload.text || '');
  return match ? match[1] : null;
};

const createAtomicUserStore = () => {
  const store = new Map();

  const matchesAtomicFilter = (record, filter) => {
    if (
      filter.passwordResetTokenHash !== undefined &&
      record.passwordResetTokenHash !== filter.passwordResetTokenHash
    ) {
      return false;
    }
    if (filter.passwordResetExpiresAt?.$gt !== undefined) {
      const exp = record.passwordResetExpiresAt
        ? new Date(record.passwordResetExpiresAt).getTime()
        : 0;
      if (!(exp > new Date(filter.passwordResetExpiresAt.$gt).getTime())) {
        return false;
      }
    }
    if (filter.passwordResetExpiresAt?.$lte !== undefined) {
      const exp = record.passwordResetExpiresAt
        ? new Date(record.passwordResetExpiresAt).getTime()
        : 0;
      if (!(exp <= new Date(filter.passwordResetExpiresAt.$lte).getTime())) {
        return false;
      }
    }
    return true;
  };

  vi.spyOn(User, 'create').mockImplementation(async (doc) => {
    const record = {
      _id: new mongoose.Types.ObjectId(),
      name: doc.name,
      email: doc.email,
      passwordHash: doc.passwordHash,
      passwordResetTokenHash: null,
      passwordResetExpiresAt: null,
      tokenVersion: 0,
    };
    store.set(String(record._id), record);
    return record;
  });

  vi.spyOn(User, 'findById').mockImplementation(async (id) => store.get(String(id)) || null);

  vi.spyOn(User, 'findOne').mockImplementation((query) => {
    let matched = null;
    for (const rec of store.values()) {
      if (query.email && rec.email === query.email) {
        matched = rec;
        break;
      }
    }
    const promise = Promise.resolve(matched);
    promise.select = () => Promise.resolve(matched);
    return promise;
  });

  vi.spyOn(User, 'updateOne').mockImplementation(async (filter, update) => {
    const rec = store.get(String(filter._id));
    if (!rec) return { modifiedCount: 0 };
    Object.assign(rec, update.$set);
    return { modifiedCount: 1 };
  });

  // Simulates single-document atomicity of MongoDB findOneAndUpdate
  vi.spyOn(User, 'findOneAndUpdate').mockImplementation(async (filter, update) => {
    for (const rec of store.values()) {
      if (matchesAtomicFilter(rec, filter)) {
        if (update.$set) {
          Object.assign(rec, update.$set);
        }
        if (update.$inc?.tokenVersion) {
          rec.tokenVersion = (rec.tokenVersion || 0) + update.$inc.tokenVersion;
        }
        return { ...rec };
      }
    }
    return null;
  });

  return store;
};

describe('Password Recovery & JWT Session Invalidation APIs', () => {
  const originalJwtSecret = process.env.JWT_SECRET;
  const originalJwtExpiresIn = process.env.JWT_EXPIRES_IN;
  const originalClientUrl = process.env.CLIENT_URL;
  const originalNodeEnv = process.env.NODE_ENV;

  let sentEmails;
  let mockTransport;

  beforeEach(() => {
    vi.restoreAllMocks();
    resetAuthRateLimiters();
    resetMailTransport();
    process.env.JWT_SECRET = TEST_JWT_SECRET;
    process.env.JWT_EXPIRES_IN = '1h';
    process.env.CLIENT_URL = 'https://app.incidentdesk.example';
    process.env.NODE_ENV = 'test';

    sentEmails = [];
    mockTransport = {
      sendMail: vi.fn(async (mail) => {
        sentEmails.push(mail);
        return { messageId: 'mock-msg-id' };
      }),
    };
    setMailTransport(mockTransport);
  });

  afterEach(() => {
    resetMailTransport();
    process.env.JWT_SECRET = originalJwtSecret;
    process.env.JWT_EXPIRES_IN = originalJwtExpiresIn;
    process.env.CLIENT_URL = originalClientUrl;
    process.env.NODE_ENV = originalNodeEnv;
  });

  describe('POST /api/auth/forgot-password', () => {
    it('generates a SHA-256 hashed single-use token, sends reset email via CLIENT_URL, and never leaks the token', async () => {
      const userId = new mongoose.Types.ObjectId();
      const userRecord = {
        _id: userId,
        name: 'Atharv Harde',
        email: 'atharv@example.com',
      };

      vi.spyOn(User, 'findOne').mockResolvedValue(userRecord);
      const updateSpy = vi.spyOn(User, 'updateOne').mockResolvedValue({ modifiedCount: 1 });

      const beforeMs = Date.now();
      const response = await request(app)
        .post('/api/auth/forgot-password')
        .set('Host', 'evil-attacker.example')
        .send({ email: '  ATHARV@Example.COM  ' });
      const afterMs = Date.now();

      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        success: true,
        message: FORGOT_PASSWORD_GENERIC_MESSAGE,
      });

      expect(mockTransport.sendMail).toHaveBeenCalledTimes(1);
      const mail = sentEmails[0];
      expect(mail.to).toBe('atharv@example.com');
      expect(mail.subject).toBe('Reset your IncidentDesk password');
      expect(mail.text).toContain('https://app.incidentdesk.example/reset-password?token=');
      expect(mail.html).toContain('https://app.incidentdesk.example/reset-password?token=');
      expect(mail.text).not.toContain('evil-attacker.example');
      expect(mail.text).toContain('15 minutes');

      const rawToken = extractResetTokenFromEmail(mail);
      expect(rawToken).toMatch(/^[0-9a-f]{64}$/);
      expect(JSON.stringify(response.body)).not.toContain(rawToken);

      expect(updateSpy).toHaveBeenCalledTimes(1);
      const [filterArg, updateArg] = updateSpy.mock.calls[0];
      expect(filterArg).toEqual({ _id: userId });
      expect(updateArg.$set.passwordResetTokenHash).toBe(hashResetToken(rawToken));
      expect(updateArg.$set.passwordResetTokenHash).not.toBe(rawToken);

      const expiresAtMs = new Date(updateArg.$set.passwordResetExpiresAt).getTime();
      expect(expiresAtMs).toBeGreaterThanOrEqual(beforeMs + RESET_TOKEN_TTL_MS - 1000);
      expect(expiresAtMs).toBeLessThanOrEqual(afterMs + RESET_TOKEN_TTL_MS + 1000);
    });

    it('returns the exact same generic response for non-existing emails without sending mail', async () => {
      vi.spyOn(User, 'findOne').mockResolvedValue(null);
      const updateSpy = vi.spyOn(User, 'updateOne');

      const response = await request(app)
        .post('/api/auth/forgot-password')
        .send({ email: 'missing@example.com' });

      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        success: true,
        message: FORGOT_PASSWORD_GENERIC_MESSAGE,
      });
      expect(mockTransport.sendMail).not.toHaveBeenCalled();
      expect(updateSpy).not.toHaveBeenCalled();
    });

    it('applies timing floor equalization for non-existing accounts when configured', async () => {
      vi.spyOn(User, 'findOne').mockResolvedValue(null);

      const start = Date.now();
      const result = await requestPasswordReset(
        { email: 'missing-timing@example.com' },
        { minResponseMs: 50 }
      );
      const elapsed = Date.now() - start;

      expect(result.message).toBe(FORGOT_PASSWORD_GENERIC_MESSAGE);
      expect(elapsed).toBeGreaterThanOrEqual(45);
    });

    it('rejects invalid email formats with HTTP 400', async () => {
      const response = await request(app)
        .post('/api/auth/forgot-password')
        .send({ email: 'not-a-valid-email' });

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
      expect(mockTransport.sendMail).not.toHaveBeenCalled();
    });

    it('invalidates the generated reset token and preserves generic response if mail delivery fails', async () => {
      const userId = new mongoose.Types.ObjectId();
      vi.spyOn(User, 'findOne').mockResolvedValue({
        _id: userId,
        name: 'Atharv',
        email: 'atharv@example.com',
      });
      const updateSpy = vi.spyOn(User, 'updateOne').mockResolvedValue({ modifiedCount: 1 });
      setMailTransport({
        sendMail: vi.fn().mockRejectedValue(new Error('SMTP connection refused')),
      });

      const response = await request(app)
        .post('/api/auth/forgot-password')
        .send({ email: 'atharv@example.com' });

      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        success: true,
        message: FORGOT_PASSWORD_GENERIC_MESSAGE,
      });
      expect(updateSpy).toHaveBeenCalledTimes(2);
      expect(updateSpy.mock.calls[1][1]).toEqual({
        $set: {
          passwordResetTokenHash: null,
          passwordResetExpiresAt: null,
        },
      });
    });

    it('invalidates any previous reset token when a new reset request is submitted', async () => {
      const userId = new mongoose.Types.ObjectId();
      vi.spyOn(User, 'findOne').mockResolvedValue({
        _id: userId,
        name: 'Atharv',
        email: 'atharv@example.com',
      });

      const storedHashes = [];
      vi.spyOn(User, 'updateOne').mockImplementation(async (_filter, update) => {
        storedHashes.push(update.$set.passwordResetTokenHash);
        return { modifiedCount: 1 };
      });

      await request(app).post('/api/auth/forgot-password').send({ email: 'atharv@example.com' });
      await request(app).post('/api/auth/forgot-password').send({ email: 'atharv@example.com' });

      expect(storedHashes).toHaveLength(2);
      expect(storedHashes[0]).not.toBe(storedHashes[1]);
      expect(extractResetTokenFromEmail(sentEmails[0])).not.toBe(
        extractResetTokenFromEmail(sentEmails[1])
      );
    });

    it('enforces rate limiting on repeated forgot-password requests with HTTP 429', async () => {
      vi.spyOn(User, 'findOne').mockResolvedValue(null);

      for (let i = 0; i < 5; i += 1) {
        const res = await request(app)
          .post('/api/auth/forgot-password')
          .send({ email: `user${i}@example.com` });
        expect(res.status).toBe(200);
      }

      const throttled = await request(app)
        .post('/api/auth/forgot-password')
        .send({ email: 'user6@example.com' });
      expect(throttled.status).toBe(429);
      expect(throttled.body.success).toBe(false);
    });
  });

  describe('POST /api/auth/reset-password (Atomic Consumption)', () => {
    it('rejects short passwords and passwords exceeding 72 UTF-8 bytes with HTTP 400', async () => {
      const dummyToken = 'a'.repeat(64);

      const tooShort = await request(app).post('/api/auth/reset-password').send({
        token: dummyToken,
        newPassword: 'short',
      });
      expect(tooShort.status).toBe(400);

      const tooManyAscii = await request(app)
        .post('/api/auth/reset-password')
        .send({
          token: dummyToken,
          newPassword: 'a'.repeat(73),
        });
      expect(tooManyAscii.status).toBe(400);

      const tooManyMultibyte = await request(app)
        .post('/api/auth/reset-password')
        .send({
          token: dummyToken,
          newPassword: '₹'.repeat(25), // 75 UTF-8 bytes
        });
      expect(tooManyMultibyte.status).toBe(400);
    });

    it('rejects invalid or unknown reset tokens with HTTP 400', async () => {
      const malformed = await request(app).post('/api/auth/reset-password').send({
        token: 'not-a-64-char-hex-token',
        newPassword: 'NewSecurePassword123',
      });
      expect(malformed.status).toBe(400);

      vi.spyOn(User, 'findOneAndUpdate').mockResolvedValue(null);

      const unknown = await request(app)
        .post('/api/auth/reset-password')
        .send({
          token: 'b'.repeat(64),
          newPassword: 'NewSecurePassword123',
        });
      expect(unknown.status).toBe(400);
      expect(unknown.body.message).toMatch(/invalid or has already been used/i);
    });

    it('rejects expired reset tokens and atomically clears stored reset fields', async () => {
      const rawToken = 'c'.repeat(64);
      const tokenHash = hashResetToken(rawToken);
      const store = createAtomicUserStore();

      const userId = new mongoose.Types.ObjectId();
      store.set(String(userId), {
        _id: userId,
        name: 'Atharv',
        email: 'atharv@example.com',
        passwordHash: 'old-hash',
        passwordResetTokenHash: tokenHash,
        passwordResetExpiresAt: new Date(Date.now() - 60_000),
        tokenVersion: 0,
      });

      const response = await request(app).post('/api/auth/reset-password').send({
        token: rawToken,
        newPassword: 'NewSecurePassword123',
      });

      expect(response.status).toBe(400);
      expect(response.body.message).toMatch(/expired/i);

      const stored = store.get(String(userId));
      expect(stored.passwordResetTokenHash).toBeNull();
      expect(stored.passwordResetExpiresAt).toBeNull();
      expect(stored.tokenVersion).toBe(0);
      expect(stored.passwordHash).toBe('old-hash');
    });

    it('consumes a valid reset token atomically under concurrent requests so only one succeeds', async () => {
      const store = createAtomicUserStore();
      const regRes = await request(app).post('/api/auth/register').send({
        name: 'Atharv Harde',
        email: 'concurrent@example.com',
        password: 'InitialPassword123',
      });
      expect(regRes.status).toBe(201);
      const userId = regRes.body.data.user.id;
      const priorJwt = regRes.body.data.accessToken;

      await request(app)
        .post('/api/auth/forgot-password')
        .send({ email: 'concurrent@example.com' });
      const rawToken = extractResetTokenFromEmail(sentEmails[0]);
      expect(rawToken).toMatch(/^[0-9a-f]{64}$/);

      // Submit two simultaneous reset requests using the exact same valid token
      const [resA, resB] = await Promise.all([
        request(app).post('/api/auth/reset-password').send({
          token: rawToken,
          newPassword: 'ConcurrentPasswordA123',
        }),
        request(app).post('/api/auth/reset-password').send({
          token: rawToken,
          newPassword: 'ConcurrentPasswordB456',
        }),
      ]);

      const statuses = [resA.status, resB.status].sort((a, b) => a - b);
      expect(statuses).toEqual([200, 400]);

      const stored = store.get(userId);
      expect(stored.passwordResetTokenHash).toBeNull();
      expect(stored.passwordResetExpiresAt).toBeNull();
      expect(stored.tokenVersion).toBe(1);

      // Exactly one of the two submitted passwords became active
      const matchesA = await bcrypt.compare('ConcurrentPasswordA123', stored.passwordHash);
      const matchesB = await bcrypt.compare('ConcurrentPasswordB456', stored.passwordHash);
      expect(Number(matchesA) + Number(matchesB)).toBe(1);

      // Prior JWT is immediately invalidated
      const meRes = await request(app)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${priorJwt}`);
      expect(meRes.status).toBe(401);
    }, 20000);

    it('enforces rate limiting on repeated reset-password attempts with HTTP 429', async () => {
      for (let i = 0; i < 10; i += 1) {
        const res = await request(app).post('/api/auth/reset-password').send({
          token: 'invalid-token',
          newPassword: 'NewSecurePassword123',
        });
        expect(res.status).toBe(400);
      }

      const throttled = await request(app).post('/api/auth/reset-password').send({
        token: 'invalid-token',
        newPassword: 'NewSecurePassword123',
      });
      expect(throttled.status).toBe(429);
      expect(throttled.body.success).toBe(false);
    });
  });

  describe('End-to-End Auth & Password Reset Lifecycle with JWT Invalidation', () => {
    it('supports register, login, /me, forgot-password, reset-password, old JWT revocation, reused-token rejection, and legacy token compatibility', async () => {
      const store = createAtomicUserStore();

      // 1. Register user
      const regRes = await request(app).post('/api/auth/register').send({
        name: 'Atharv Harde',
        email: 'atharv@example.com',
        password: 'InitialPassword123',
      });
      expect(regRes.status).toBe(201);
      const userId = regRes.body.data.user.id;
      const oldToken = regRes.body.data.accessToken;

      // 2. Verify legacy JWT (without tokenVersion claim) is accepted while tokenVersion === 0
      const legacyToken = jwt.sign({}, TEST_JWT_SECRET, {
        algorithm: JWT_ALGORITHM,
        expiresIn: 3600,
        subject: userId,
        issuer: JWT_ISSUER,
        audience: JWT_AUDIENCE,
      });
      const legacyMe = await request(app)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${legacyToken}`);
      expect(legacyMe.status).toBe(200);
      expect(legacyMe.body.data.user).toEqual({
        id: userId,
        name: 'Atharv Harde',
        email: 'atharv@example.com',
      });

      // 3. Verify current token works on /me and exposes no sensitive fields
      const meBefore = await request(app)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${oldToken}`);
      expect(meBefore.status).toBe(200);
      expect(JSON.stringify(meBefore.body)).not.toContain('passwordHash');
      expect(JSON.stringify(meBefore.body)).not.toContain('passwordResetTokenHash');
      expect(JSON.stringify(meBefore.body)).not.toContain('tokenVersion');

      // 4. Forgot password triggers email with raw token
      const forgotRes = await request(app)
        .post('/api/auth/forgot-password')
        .send({ email: 'atharv@example.com' });
      expect(forgotRes.status).toBe(200);
      const resetToken = extractResetTokenFromEmail(sentEmails[0]);
      expect(resetToken).toMatch(/^[0-9a-f]{64}$/);

      // 5. Reset password succeeds, increments tokenVersion, clears reset fields, returns NO JWT
      const resetRes = await request(app).post('/api/auth/reset-password').send({
        token: resetToken,
        newPassword: 'UpdatedPassword456',
      });
      expect(resetRes.status).toBe(200);
      expect(resetRes.body.data).toBeUndefined();

      const storedRecord = store.get(userId);
      expect(storedRecord.passwordResetTokenHash).toBeNull();
      expect(storedRecord.passwordResetExpiresAt).toBeNull();
      expect(storedRecord.tokenVersion).toBe(1);
      expect(await bcrypt.compare('UpdatedPassword456', storedRecord.passwordHash)).toBe(true);

      // 6. Reusing the same reset token is rejected
      const reusedRes = await request(app).post('/api/auth/reset-password').send({
        token: resetToken,
        newPassword: 'AnotherPassword789',
      });
      expect(reusedRes.status).toBe(400);

      // 7. Previously issued JWT AND legacy JWT are rejected with HTTP 401
      const oldTokenMe = await request(app)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${oldToken}`);
      expect(oldTokenMe.status).toBe(401);

      const legacyAfterReset = await request(app)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${legacyToken}`);
      expect(legacyAfterReset.status).toBe(401);

      // 8. Old password fails login
      const badLogin = await request(app).post('/api/auth/login').send({
        email: 'atharv@example.com',
        password: 'InitialPassword123',
      });
      expect(badLogin.status).toBe(401);

      // 9. New password succeeds login and newly issued JWT works on /me
      const goodLogin = await request(app).post('/api/auth/login').send({
        email: 'atharv@example.com',
        password: 'UpdatedPassword456',
      });
      expect(goodLogin.status).toBe(200);
      const newToken = goodLogin.body.data.accessToken;
      const decodedNew = jwt.verify(newToken, TEST_JWT_SECRET, {
        algorithms: [JWT_ALGORITHM],
        issuer: JWT_ISSUER,
        audience: JWT_AUDIENCE,
      });
      expect(decodedNew.tokenVersion).toBe(1);

      const meAfter = await request(app)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${newToken}`);
      expect(meAfter.status).toBe(200);
      expect(meAfter.body.data.user.id).toBe(userId);
    }, 20000);
  });

  describe('Resend HTTP Email Transport & Error Handling', () => {
    const originalResendApiKey = process.env.RESEND_API_KEY;
    const originalMailFrom = process.env.MAIL_FROM;

    beforeEach(() => {
      resetMailTransport();
      process.env.RESEND_API_KEY = 're_test_secret_api_key_9876543210';
      process.env.MAIL_FROM = 'IncidentDesk <onboarding@resend.dev>';
    });

    afterEach(() => {
      resetMailTransport();
      if (originalResendApiKey === undefined) {
        delete process.env.RESEND_API_KEY;
      } else {
        process.env.RESEND_API_KEY = originalResendApiKey;
      }
      if (originalMailFrom === undefined) {
        delete process.env.MAIL_FROM;
      } else {
        process.env.MAIL_FROM = originalMailFrom;
      }
    });

    it('sends a branded password reset email via POST https://api.resend.com/emails and returns provider messageId', async () => {
      const fetchMock = vi.fn(async () => ({
        ok: true,
        status: 200,
        json: async () => ({ id: 're_msg_abc123' }),
      }));
      setMailFetch(fetchMock);

      const userId = new mongoose.Types.ObjectId();
      vi.spyOn(User, 'findOne').mockResolvedValue({
        _id: userId,
        name: 'Atharv Harde',
        email: 'atharv@example.com',
      });
      const updateSpy = vi.spyOn(User, 'updateOne').mockResolvedValue({ modifiedCount: 1 });

      const response = await request(app)
        .post('/api/auth/forgot-password')
        .send({ email: 'atharv@example.com' });

      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        success: true,
        message: FORGOT_PASSWORD_GENERIC_MESSAGE,
      });

      expect(fetchMock).toHaveBeenCalledTimes(1);
      const [url, options] = fetchMock.mock.calls[0];
      expect(url).toBe(RESEND_API_URL);
      expect(options.method).toBe('POST');
      expect(options.headers.Authorization).toBe('Bearer re_test_secret_api_key_9876543210');
      expect(options.headers['Content-Type']).toBe('application/json');
      expect(options.signal).toBeInstanceOf(AbortSignal);

      const payload = JSON.parse(options.body);
      expect(payload.from).toBe('IncidentDesk <onboarding@resend.dev>');
      expect(payload.to).toEqual(['atharv@example.com']);
      expect(payload.subject).toBe('Reset your IncidentDesk password');
      expect(payload.html).toContain('Incident<span style="color:#4F46E5;">Desk</span>');
      expect(payload.text).toContain('https://app.incidentdesk.example/reset-password?token=');

      const rawToken = extractResetTokenFromEmail(payload);
      expect(rawToken).toMatch(/^[0-9a-f]{64}$/);
      expect(JSON.stringify(response.body)).not.toContain(rawToken);
      expect(JSON.stringify(response.body)).not.toContain('re_test_secret_api_key_9876543210');

      // Token remains stored because Resend confirmed delivery
      expect(updateSpy).toHaveBeenCalledTimes(1);
    });

    it('rejects provider 403/422 errors and malformed 200 responses without claiming delivery, rolling back reset token', async () => {
      const fetchMock = vi.fn(async () => ({
        ok: false,
        status: 403,
        json: async () => ({
          statusCode: 403,
          name: 'validation_error',
          message: 'You can only send testing emails to your own email address.',
        }),
      }));
      setMailFetch(fetchMock);

      await expect(
        sendPasswordResetEmail({
          to: 'other@example.com',
          name: 'Other User',
          resetUrl: 'https://app.incidentdesk.example/reset-password?token=abc',
        })
      ).rejects.toMatchObject({
        code: 'MAIL_PROVIDER_REJECTED',
        providerStatus: 403,
      });

      // Also verify 200 without an id is never treated as delivered
      setMailFetch(
        vi.fn(async () => ({
          ok: true,
          status: 200,
          json: async () => ({}),
        }))
      );
      await expect(
        sendPasswordResetEmail({
          to: 'other@example.com',
          name: 'Other User',
          resetUrl: 'https://app.incidentdesk.example/reset-password?token=abc',
        })
      ).rejects.toMatchObject({
        code: 'MAIL_INVALID_RESPONSE',
      });

      // End-to-end forgot-password rolls back token and keeps generic 200 response on 422 rejection
      setMailFetch(
        vi.fn(async () => ({
          ok: false,
          status: 422,
          json: async () => ({ name: 'validation_error', message: 'Unverified domain' }),
        }))
      );
      const userId = new mongoose.Types.ObjectId();
      vi.spyOn(User, 'findOne').mockResolvedValue({
        _id: userId,
        name: 'Atharv',
        email: 'atharv@example.com',
      });
      const updateSpy = vi.spyOn(User, 'updateOne').mockResolvedValue({ modifiedCount: 1 });

      const res = await request(app)
        .post('/api/auth/forgot-password')
        .send({ email: 'atharv@example.com' });

      expect(res.status).toBe(200);
      expect(res.body).toEqual({
        success: true,
        message: FORGOT_PASSWORD_GENERIC_MESSAGE,
      });
      expect(updateSpy).toHaveBeenCalledTimes(2);
      expect(updateSpy.mock.calls[1][1]).toEqual({
        $set: { passwordResetTokenHash: null, passwordResetExpiresAt: null },
      });
    });

    it('handles invalid Resend API key (HTTP 401), rolls back reset token, preserves generic response, and leaks neither key nor token in logs', async () => {
      const secretKey = 're_super_secret_invalid_key_999999';
      process.env.RESEND_API_KEY = secretKey;
      process.env.NODE_ENV = 'production';

      const fetchMock = vi.fn(async () => ({
        ok: false,
        status: 401,
        json: async () => ({
          statusCode: 401,
          name: 'invalid_api_key',
          message: `API key ${secretKey} is invalid`,
        }),
      }));
      setMailFetch(fetchMock);

      await expect(
        sendPasswordResetEmail({
          to: 'atharv@example.com',
          name: 'Atharv',
          resetUrl: 'https://app.incidentdesk.example/reset-password?token=deadbeef',
        })
      ).rejects.toMatchObject({
        code: 'MAIL_INVALID_API_KEY',
        providerStatus: 401,
      });

      const userId = new mongoose.Types.ObjectId();
      vi.spyOn(User, 'findOne').mockResolvedValue({
        _id: userId,
        name: 'Atharv',
        email: 'atharv@example.com',
      });
      const updateSpy = vi.spyOn(User, 'updateOne').mockResolvedValue({ modifiedCount: 1 });
      const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

      const result = await requestPasswordReset(
        { email: 'atharv@example.com' },
        { minResponseMs: 0 }
      );

      expect(result).toEqual({ message: FORGOT_PASSWORD_GENERIC_MESSAGE });
      expect(updateSpy).toHaveBeenCalledTimes(2);
      expect(updateSpy.mock.calls[1][1]).toEqual({
        $set: { passwordResetTokenHash: null, passwordResetExpiresAt: null },
      });

      const sentBody = JSON.parse(fetchMock.mock.calls[1][1].body);
      const rawToken = extractResetTokenFromEmail(sentBody);
      expect(rawToken).toMatch(/^[0-9a-f]{64}$/);

      expect(consoleErrorSpy).toHaveBeenCalledTimes(1);
      const loggedOutput = consoleErrorSpy.mock.calls.flat().join(' ');
      expect(loggedOutput).toContain('MAIL_INVALID_API_KEY');
      expect(loggedOutput).not.toContain(secretKey);
      expect(loggedOutput).not.toContain(rawToken);
      expect(loggedOutput).not.toContain('atharv@example.com');
    });

    it('aborts hung requests on network timeout and handles network errors safely', async () => {
      setMailTimeoutMs(25);
      setMailFetch(
        vi.fn(
          (_url, { signal }) =>
            new Promise((_resolve, reject) => {
              signal.addEventListener('abort', () => {
                const abortErr = new Error('The operation was aborted');
                abortErr.name = 'AbortError';
                reject(abortErr);
              });
            })
        )
      );

      await expect(
        sendPasswordResetEmail({
          to: 'atharv@example.com',
          name: 'Atharv',
          resetUrl: 'https://app.incidentdesk.example/reset-password?token=timeouttest',
        })
      ).rejects.toMatchObject({
        code: 'MAIL_TIMEOUT',
        statusCode: 504,
      });

      const userId = new mongoose.Types.ObjectId();
      vi.spyOn(User, 'findOne').mockResolvedValue({
        _id: userId,
        name: 'Atharv',
        email: 'atharv@example.com',
      });
      const updateSpy = vi.spyOn(User, 'updateOne').mockResolvedValue({ modifiedCount: 1 });

      const res = await request(app)
        .post('/api/auth/forgot-password')
        .send({ email: 'atharv@example.com' });

      expect(res.status).toBe(200);
      expect(res.body).toEqual({
        success: true,
        message: FORGOT_PASSWORD_GENERIC_MESSAGE,
      });
      expect(updateSpy).toHaveBeenCalledTimes(2);

      // Also verify raw network errors map to MAIL_NETWORK_ERROR
      setMailFetch(vi.fn().mockRejectedValue(new TypeError('fetch failed')));
      await expect(
        sendPasswordResetEmail({
          to: 'atharv@example.com',
          name: 'Atharv',
          resetUrl: 'https://app.incidentdesk.example/reset-password?token=neterr',
        })
      ).rejects.toMatchObject({
        code: 'MAIL_NETWORK_ERROR',
        statusCode: 502,
      });
    });

    it('fails cleanly with MAIL_NOT_CONFIGURED when RESEND_API_KEY or MAIL_FROM is missing and preserves generic forgot-password response', async () => {
      delete process.env.RESEND_API_KEY;
      delete process.env.MAIL_FROM;

      const fetchSpy = vi.fn();
      setMailFetch(fetchSpy);

      await expect(
        sendPasswordResetEmail({
          to: 'atharv@example.com',
          name: 'Atharv',
          resetUrl: 'https://app.incidentdesk.example/reset-password?token=missingcfg',
        })
      ).rejects.toMatchObject({
        code: 'MAIL_NOT_CONFIGURED',
        statusCode: 503,
      });
      expect(fetchSpy).not.toHaveBeenCalled();

      const userId = new mongoose.Types.ObjectId();
      vi.spyOn(User, 'findOne').mockResolvedValue({
        _id: userId,
        name: 'Atharv',
        email: 'atharv@example.com',
      });
      const updateSpy = vi.spyOn(User, 'updateOne').mockResolvedValue({ modifiedCount: 1 });

      const res = await request(app)
        .post('/api/auth/forgot-password')
        .send({ email: 'atharv@example.com' });

      expect(res.status).toBe(200);
      expect(res.body).toEqual({
        success: true,
        message: FORGOT_PASSWORD_GENERIC_MESSAGE,
      });
      expect(updateSpy).toHaveBeenCalledTimes(2);
      expect(updateSpy.mock.calls[1][1]).toEqual({
        $set: { passwordResetTokenHash: null, passwordResetExpiresAt: null },
      });
    });
  });
});
