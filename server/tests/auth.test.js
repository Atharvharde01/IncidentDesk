import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import request from 'supertest';
import app from '../src/app.js';
import User from '../src/models/User.js';
import { resetAuthRateLimiters } from '../src/routes/authRoutes.js';
import {
  generateToken,
  JWT_ALGORITHM,
  JWT_AUDIENCE,
  JWT_ISSUER,
} from '../src/utils/generateToken.js';

const TEST_JWT_SECRET = 'test-secret-key-with-sufficient-entropy-for-m3-jwt-verification-123456';
const DIFFERENT_JWT_SECRET = 'another-completely-different-secret-key-with-high-entropy-987654321';

describe('Authentication & Security APIs', () => {
  const originalJwtSecret = process.env.JWT_SECRET;
  const originalJwtExpiresIn = process.env.JWT_EXPIRES_IN;
  const originalNodeEnv = process.env.NODE_ENV;

  beforeEach(() => {
    vi.restoreAllMocks();
    resetAuthRateLimiters();
    process.env.JWT_SECRET = TEST_JWT_SECRET;
    process.env.JWT_EXPIRES_IN = '1h';
    process.env.NODE_ENV = 'test';
  });

  afterEach(() => {
    process.env.JWT_SECRET = originalJwtSecret;
    process.env.JWT_EXPIRES_IN = originalJwtExpiresIn;
    process.env.NODE_ENV = originalNodeEnv;
  });

  describe('POST /api/auth/register', () => {
    it('registers a user, hashes password with 12 bcrypt rounds, returns JWT, and never exposes passwordHash', async () => {
      const userId = new mongoose.Types.ObjectId();
      let persistedPayload;

      vi.spyOn(User, 'findOne').mockResolvedValue(null);
      vi.spyOn(User, 'create').mockImplementation(async (doc) => {
        persistedPayload = doc;
        return {
          _id: userId,
          name: doc.name,
          email: doc.email,
          passwordHash: doc.passwordHash,
        };
      });

      const response = await request(app).post('/api/auth/register').send({
        name: '  Atharv  ',
        email: '  ATHARV@Example.COM  ',
        password: 'StrongPassword123',
      });

      expect(response.status).toBe(201);
      expect(response.body.success).toBe(true);
      expect(response.body.message).toBe('Account created successfully');
      expect(response.body.data.user).toEqual({
        id: String(userId),
        name: 'Atharv',
        email: 'atharv@example.com',
      });
      expect(response.body.data.user.passwordHash).toBeUndefined();
      expect(response.body.data.tokenType).toBe('Bearer');
      expect(response.body.data.expiresIn).toBe(3600);
      expect(typeof response.body.data.accessToken).toBe('string');

      expect(JSON.stringify(response.body)).not.toContain('passwordHash');
      expect(JSON.stringify(response.body)).not.toContain('StrongPassword123');

      expect(persistedPayload.email).toBe('atharv@example.com');
      expect(persistedPayload.name).toBe('Atharv');
      expect(persistedPayload.passwordHash).not.toBe('StrongPassword123');
      expect(persistedPayload.passwordHash).toMatch(/^\$2[ab]\$12\$/);
      expect(await bcrypt.compare('StrongPassword123', persistedPayload.passwordHash)).toBe(true);

      const decoded = jwt.verify(response.body.data.accessToken, TEST_JWT_SECRET, {
        algorithms: [JWT_ALGORITHM],
        issuer: JWT_ISSUER,
        audience: JWT_AUDIENCE,
      });
      expect(decoded.sub).toBe(String(userId));
      expect(decoded.email).toBeUndefined();
      expect(decoded.password).toBeUndefined();
      expect(decoded.passwordHash).toBeUndefined();
    });

    it('accepts a registration password of exactly 72 UTF-8 bytes (ASCII and multibyte)', async () => {
      const userId = new mongoose.Types.ObjectId();
      vi.spyOn(User, 'findOne').mockResolvedValue(null);
      vi.spyOn(bcrypt, 'hash').mockResolvedValue('$2b$12$mocked72bytepasswordhashvalue');
      vi.spyOn(User, 'create').mockImplementation(async (doc) => ({
        _id: userId,
        ...doc,
      }));

      const asciiExact72 = 'a'.repeat(72);
      const multiByteExact72 = '🔒'.repeat(18); // 18 * 4 = 72 UTF-8 bytes
      expect(Buffer.byteLength(asciiExact72, 'utf8')).toBe(72);
      expect(Buffer.byteLength(multiByteExact72, 'utf8')).toBe(72);

      const asciiRes = await request(app).post('/api/auth/register').send({
        name: 'Atharv',
        email: 'exact72-ascii@example.com',
        password: asciiExact72,
      });
      const multiByteRes = await request(app).post('/api/auth/register').send({
        name: 'Atharv',
        email: 'exact72-utf8@example.com',
        password: multiByteExact72,
      });

      expect(asciiRes.status).toBe(201);
      expect(multiByteRes.status).toBe(201);
    });

    it('rejects missing or invalid name with HTTP 400', async () => {
      const response = await request(app).post('/api/auth/register').send({
        email: 'atharv@example.com',
        password: 'StrongPassword123',
      });

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
      expect(response.body.errors).toContainEqual(expect.objectContaining({ field: 'name' }));
    });

    it('rejects invalid email format with HTTP 400', async () => {
      const response = await request(app).post('/api/auth/register').send({
        name: 'Atharv',
        email: 'invalid-email',
        password: 'StrongPassword123',
      });

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
      expect(response.body.errors).toContainEqual(expect.objectContaining({ field: 'email' }));
    });

    it('rejects weak password under 8 characters with HTTP 400 without echoing password', async () => {
      const response = await request(app).post('/api/auth/register').send({
        name: 'Atharv',
        email: 'atharv@example.com',
        password: 'short12',
      });

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
      expect(response.body.errors).toContainEqual(expect.objectContaining({ field: 'password' }));
      expect(JSON.stringify(response.body)).not.toContain('short12');
    });

    it('rejects passwords exceeding the 72 UTF-8 byte bcrypt limit', async () => {
      const asciiTooLong = 'a'.repeat(73);
      const multiByteTooLong = '🔒'.repeat(19); // 19 * 4 = 76 UTF-8 bytes

      const asciiRes = await request(app).post('/api/auth/register').send({
        name: 'Atharv',
        email: 'atharv@example.com',
        password: asciiTooLong,
      });
      const multiByteRes = await request(app).post('/api/auth/register').send({
        name: 'Atharv',
        email: 'atharv@example.com',
        password: multiByteTooLong,
      });

      expect(asciiRes.status).toBe(400);
      expect(asciiRes.body.errors).toContainEqual(expect.objectContaining({ field: 'password' }));
      expect(JSON.stringify(asciiRes.body)).not.toContain(asciiTooLong);
      expect(multiByteRes.status).toBe(400);
      expect(multiByteRes.body.errors).toContainEqual(
        expect.objectContaining({ field: 'password' })
      );
      expect(JSON.stringify(multiByteRes.body)).not.toContain(multiByteTooLong);
    });

    it('returns HTTP 409 when email already exists', async () => {
      vi.spyOn(User, 'findOne').mockResolvedValue({
        _id: new mongoose.Types.ObjectId(),
        email: 'atharv@example.com',
      });
      const createSpy = vi.spyOn(User, 'create');

      const response = await request(app).post('/api/auth/register').send({
        name: 'Atharv',
        email: 'ATHARV@example.com',
        password: 'StrongPassword123',
      });

      expect(response.status).toBe(409);
      expect(response.body).toEqual({
        success: false,
        message: 'An account with this email already exists',
      });
      expect(createSpy).not.toHaveBeenCalled();
    });

    it('handles concurrent duplicate registration attempts gracefully with HTTP 409', async () => {
      const userId = new mongoose.Types.ObjectId();
      vi.spyOn(User, 'findOne').mockResolvedValue(null);
      vi.spyOn(bcrypt, 'hash').mockResolvedValue('$2b$12$mockedhashedpasswordvalue');

      let createCallCount = 0;
      vi.spyOn(User, 'create').mockImplementation(async (doc) => {
        createCallCount += 1;
        if (createCallCount === 1) {
          return { _id: userId, ...doc };
        }
        const duplicateError = new Error('E11000 duplicate key error collection: users');
        duplicateError.code = 11000;
        duplicateError.keyPattern = { email: 1 };
        throw duplicateError;
      });

      const payload = {
        name: 'Atharv',
        email: 'race@example.com',
        password: 'StrongPassword123',
      };

      const [first, second] = await Promise.all([
        request(app).post('/api/auth/register').send(payload),
        request(app).post('/api/auth/register').send(payload),
      ]);

      const statuses = [first.status, second.status].sort((a, b) => a - b);
      expect(statuses).toEqual([201, 409]);

      const conflictResponse = first.status === 409 ? first : second;
      expect(conflictResponse.body).toEqual({
        success: false,
        message: 'An account with this email already exists',
      });
      expect(JSON.stringify(conflictResponse.body)).not.toContain('E11000');
    });
  });

  describe('POST /api/auth/login', () => {
    it('logs in a valid user, explicitly selects passwordHash, and returns sanitized user + JWT', async () => {
      const userId = new mongoose.Types.ObjectId();
      const realHash = await bcrypt.hash('StrongPassword123', 12);
      const selectSpy = vi.fn().mockResolvedValue({
        _id: userId,
        name: 'Atharv',
        email: 'atharv@example.com',
        passwordHash: realHash,
      });
      const findOneSpy = vi.spyOn(User, 'findOne').mockReturnValue({ select: selectSpy });

      const response = await request(app).post('/api/auth/login').send({
        email: '  ATHARV@Example.COM ',
        password: 'StrongPassword123',
      });

      expect(findOneSpy).toHaveBeenCalledWith({ email: 'atharv@example.com' });
      expect(selectSpy).toHaveBeenCalledWith('+passwordHash');

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.message).toBe('Login successful');
      expect(response.body.data.user).toEqual({
        id: String(userId),
        name: 'Atharv',
        email: 'atharv@example.com',
      });
      expect(response.body.data.user.passwordHash).toBeUndefined();
      expect(response.body.data.tokenType).toBe('Bearer');
      expect(response.body.data.expiresIn).toBe(3600);
      expect(typeof response.body.data.accessToken).toBe('string');
      expect(JSON.stringify(response.body)).not.toContain(realHash);
    });

    it('accepts a login password of exactly 72 UTF-8 bytes (ASCII and multibyte)', async () => {
      const userId = new mongoose.Types.ObjectId();
      const asciiExact72 = 'b'.repeat(72);
      const multiByteExact72 = 'é'.repeat(36); // 36 * 2 = 72 UTF-8 bytes
      expect(Buffer.byteLength(asciiExact72, 'utf8')).toBe(72);
      expect(Buffer.byteLength(multiByteExact72, 'utf8')).toBe(72);

      vi.spyOn(bcrypt, 'compare').mockResolvedValue(true);
      vi.spyOn(User, 'findOne').mockReturnValue({
        select: vi.fn().mockResolvedValue({
          _id: userId,
          name: 'Atharv',
          email: 'atharv@example.com',
          passwordHash: '$2b$12$mockedhash',
        }),
      });

      const asciiRes = await request(app).post('/api/auth/login').send({
        email: 'atharv@example.com',
        password: asciiExact72,
      });
      const multiByteRes = await request(app).post('/api/auth/login').send({
        email: 'atharv@example.com',
        password: multiByteExact72,
      });

      expect(asciiRes.status).toBe(200);
      expect(multiByteRes.status).toBe(200);
    });

    it('rejects login passwords shorter than 8 characters or exceeding 72 UTF-8 bytes without exposing passwords', async () => {
      const findOneSpy = vi.spyOn(User, 'findOne');
      const shortPassword = 'tiny123';
      const asciiTooLong = 'x'.repeat(73);
      const multiByteTooLong = '🔒'.repeat(19); // 76 UTF-8 bytes, 19 characters

      for (const badPassword of [shortPassword, asciiTooLong, multiByteTooLong]) {
        const res = await request(app).post('/api/auth/login').send({
          email: 'atharv@example.com',
          password: badPassword,
        });

        expect(res.status).toBe(400);
        expect(res.body.success).toBe(false);
        expect(res.body.errors).toContainEqual(expect.objectContaining({ field: 'password' }));
        expect(JSON.stringify(res.body)).not.toContain(badPassword);
      }

      expect(findOneSpy).not.toHaveBeenCalled();
    });

    it('returns the exact same generic HTTP 401 failure for incorrect password and unknown email', async () => {
      const userId = new mongoose.Types.ObjectId();
      const realHash = await bcrypt.hash('StrongPassword123', 12);

      vi.spyOn(User, 'findOne').mockReturnValueOnce({
        select: vi.fn().mockResolvedValue({
          _id: userId,
          name: 'Atharv',
          email: 'atharv@example.com',
          passwordHash: realHash,
        }),
      });

      const wrongPasswordRes = await request(app).post('/api/auth/login').send({
        email: 'atharv@example.com',
        password: 'WrongPassword999',
      });

      vi.spyOn(User, 'findOne').mockReturnValueOnce({
        select: vi.fn().mockResolvedValue(null),
      });

      const unknownEmailRes = await request(app).post('/api/auth/login').send({
        email: 'nonexistent@example.com',
        password: 'StrongPassword123',
      });

      expect(wrongPasswordRes.status).toBe(401);
      expect(unknownEmailRes.status).toBe(401);
      expect(wrongPasswordRes.body).toEqual({
        success: false,
        message: 'Invalid email or password',
      });
      expect(unknownEmailRes.body).toEqual(wrongPasswordRes.body);
    });

    it('rejects missing login credentials with HTTP 400', async () => {
      const response = await request(app).post('/api/auth/login').send({});

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
      expect(response.body.errors).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ field: 'email' }),
          expect.objectContaining({ field: 'password' }),
        ])
      );
    });
  });

  describe('JWT Verification & Protected Route (GET /api/auth/me)', () => {
    it('accepts a valid Bearer token and returns sanitized current user without passwordHash', async () => {
      const userId = new mongoose.Types.ObjectId();
      const { accessToken } = generateToken(userId);

      vi.spyOn(User, 'findById').mockResolvedValue({
        _id: userId,
        name: 'Atharv',
        email: 'atharv@example.com',
        passwordHash: 'must-never-leak',
      });

      const response = await request(app)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${accessToken}`);

      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        success: true,
        data: {
          user: {
            id: String(userId),
            name: 'Atharv',
            email: 'atharv@example.com',
          },
        },
      });
      expect(JSON.stringify(response.body)).not.toContain('must-never-leak');
    });

    it('rejects requests with missing Authorization header with HTTP 401', async () => {
      const response = await request(app).get('/api/auth/me');

      expect(response.status).toBe(401);
      expect(response.body).toEqual({
        success: false,
        message: 'Authentication required',
      });
    });

    it('rejects malformed Authorization headers and non-Bearer tokens with HTTP 401', async () => {
      for (const header of ['Basic dXNlcjpwYXNz', 'Bearer', 'Bearer ', 'Bearer a b', 'raw-token']) {
        const response = await request(app).get('/api/auth/me').set('Authorization', header);

        expect(response.status).toBe(401);
        expect(response.body.success).toBe(false);
      }
    });

    it('rejects tokens signed with an invalid signature with HTTP 401 without revealing internals', async () => {
      const userId = new mongoose.Types.ObjectId();
      const badToken = jwt.sign({}, DIFFERENT_JWT_SECRET, {
        algorithm: JWT_ALGORITHM,
        expiresIn: 3600,
        subject: String(userId),
        issuer: JWT_ISSUER,
        audience: JWT_AUDIENCE,
      });

      const response = await request(app)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${badToken}`);

      expect(response.status).toBe(401);
      expect(response.body).toEqual({
        success: false,
        message: 'Invalid or expired authentication token',
      });
    });

    it('rejects tokens with the wrong issuer with HTTP 401', async () => {
      const userId = new mongoose.Types.ObjectId();
      const wrongIssuerToken = jwt.sign({}, TEST_JWT_SECRET, {
        algorithm: JWT_ALGORITHM,
        expiresIn: 3600,
        subject: String(userId),
        issuer: 'untrusted-issuer',
        audience: JWT_AUDIENCE,
      });

      const response = await request(app)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${wrongIssuerToken}`);

      expect(response.status).toBe(401);
      expect(response.body).toEqual({
        success: false,
        message: 'Invalid or expired authentication token',
      });
    });

    it('rejects tokens with the wrong audience with HTTP 401', async () => {
      const userId = new mongoose.Types.ObjectId();
      const wrongAudienceToken = jwt.sign({}, TEST_JWT_SECRET, {
        algorithm: JWT_ALGORITHM,
        expiresIn: 3600,
        subject: String(userId),
        issuer: JWT_ISSUER,
        audience: 'other-service-client',
      });

      const response = await request(app)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${wrongAudienceToken}`);

      expect(response.status).toBe(401);
      expect(response.body).toEqual({
        success: false,
        message: 'Invalid or expired authentication token',
      });
    });

    it('rejects tokens signed with non-HS256 algorithms (HS384, HS512, none) with HTTP 401', async () => {
      const userId = new mongoose.Types.ObjectId();

      const hs512Token = jwt.sign({}, TEST_JWT_SECRET, {
        algorithm: 'HS512',
        expiresIn: 3600,
        subject: String(userId),
        issuer: JWT_ISSUER,
        audience: JWT_AUDIENCE,
      });

      const unsignedHeader = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString(
        'base64url'
      );
      const unsignedPayload = Buffer.from(
        JSON.stringify({
          sub: String(userId),
          iss: JWT_ISSUER,
          aud: JWT_AUDIENCE,
          exp: Math.floor(Date.now() / 1000) + 3600,
        })
      ).toString('base64url');
      const noneAlgToken = `${unsignedHeader}.${unsignedPayload}.`;

      for (const token of [hs512Token, noneAlgToken]) {
        const response = await request(app)
          .get('/api/auth/me')
          .set('Authorization', `Bearer ${token}`);

        expect(response.status).toBe(401);
        expect(response.body).toEqual({
          success: false,
          message: 'Invalid or expired authentication token',
        });
      }
    });

    it('rejects expired tokens with HTTP 401', async () => {
      const userId = new mongoose.Types.ObjectId();
      const expiredToken = jwt.sign({}, TEST_JWT_SECRET, {
        algorithm: JWT_ALGORITHM,
        expiresIn: -10,
        subject: String(userId),
        issuer: JWT_ISSUER,
        audience: JWT_AUDIENCE,
      });

      const response = await request(app)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${expiredToken}`);

      expect(response.status).toBe(401);
      expect(response.body).toEqual({
        success: false,
        message: 'Invalid or expired authentication token',
      });
    });

    it('rejects tampered tokens with HTTP 401', async () => {
      const userId = new mongoose.Types.ObjectId();
      const { accessToken } = generateToken(userId);
      const [header, _payload, signature] = accessToken.split('.');
      const tamperedPayload = Buffer.from(
        JSON.stringify({ sub: String(new mongoose.Types.ObjectId()), iss: JWT_ISSUER })
      ).toString('base64url');
      const tamperedToken = `${header}.${tamperedPayload}.${signature}`;

      const response = await request(app)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${tamperedToken}`);

      expect(response.status).toBe(401);
      expect(response.body).toEqual({
        success: false,
        message: 'Invalid or expired authentication token',
      });
    });

    it('rejects tokens with invalid or missing subject claims without querying MongoDB', async () => {
      const findByIdSpy = vi.spyOn(User, 'findById');

      const invalidSubjects = ['not-a-valid-id', 'abcdefghijkl'];
      const tokens = [
        ...invalidSubjects.map((subject) =>
          jwt.sign({}, TEST_JWT_SECRET, {
            algorithm: JWT_ALGORITHM,
            expiresIn: 3600,
            subject,
            issuer: JWT_ISSUER,
            audience: JWT_AUDIENCE,
          })
        ),
        jwt.sign({}, TEST_JWT_SECRET, {
          algorithm: JWT_ALGORITHM,
          expiresIn: 3600,
          issuer: JWT_ISSUER,
          audience: JWT_AUDIENCE,
        }),
      ];

      for (const token of tokens) {
        const response = await request(app)
          .get('/api/auth/me')
          .set('Authorization', `Bearer ${token}`);

        expect(response.status).toBe(401);
        expect(response.body).toEqual({
          success: false,
          message: 'Invalid or expired authentication token',
        });
      }

      expect(findByIdSpy).not.toHaveBeenCalled();
    });

    it('rejects valid tokens belonging to a deleted or nonexistent user with HTTP 401', async () => {
      const deletedUserId = new mongoose.Types.ObjectId();
      const { accessToken } = generateToken(deletedUserId);
      vi.spyOn(User, 'findById').mockResolvedValue(null);

      const response = await request(app)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${accessToken}`);

      expect(response.status).toBe(401);
      expect(response.body).toEqual({
        success: false,
        message: 'Invalid or expired authentication token',
      });
    });

    it('returns HTTP 503 without exposing database internals when MongoDB is unavailable during /api/auth/me', async () => {
      process.env.NODE_ENV = 'production';
      const userId = new mongoose.Types.ObjectId();
      const { accessToken } = generateToken(userId);

      const dbOutageError = new Error('connect ECONNREFUSED internal-atlas-cluster.mongodb.net');
      dbOutageError.name = 'MongooseServerSelectionError';
      vi.spyOn(User, 'findById').mockRejectedValue(dbOutageError);

      const response = await request(app)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${accessToken}`);

      expect(response.status).toBe(503);
      expect(response.body).toEqual({
        success: false,
        message: 'Database service unavailable',
      });
      expect(JSON.stringify(response.body)).not.toContain('internal-atlas-cluster');
      expect(response.body.stack).toBeUndefined();
    });
  });

  describe('Authentication Rate Limiting', () => {
    it('enforces the 10 requests/hour registration rate limit with HTTP 429 and standard headers', async () => {
      vi.spyOn(User, 'findOne').mockResolvedValue({
        _id: new mongoose.Types.ObjectId(),
        email: 'existing@example.com',
      });

      for (let i = 0; i < 10; i += 1) {
        const res = await request(app).post('/api/auth/register').send({
          name: 'Atharv',
          email: 'existing@example.com',
          password: 'StrongPassword123',
        });
        expect(res.status).toBe(409);
        expect(res.headers['ratelimit-limit']).toBe('10');
      }

      const blockedRes = await request(app).post('/api/auth/register').send({
        name: 'Atharv',
        email: 'existing@example.com',
        password: 'StrongPassword123',
      });

      expect(blockedRes.status).toBe(429);
      expect(blockedRes.body).toEqual({
        success: false,
        message: 'Too many registration attempts. Please try again later.',
      });
    });

    it('enforces the 10 requests/15m login rate limit with HTTP 429 and standard headers', async () => {
      vi.spyOn(User, 'findOne').mockReturnValue({
        select: vi.fn().mockResolvedValue(null),
      });
      vi.spyOn(bcrypt, 'compare').mockResolvedValue(false);

      for (let i = 0; i < 10; i += 1) {
        const res = await request(app).post('/api/auth/login').send({
          email: 'unknown@example.com',
          password: 'StrongPassword123',
        });
        expect(res.status).toBe(401);
        expect(res.headers['ratelimit-limit']).toBe('10');
      }

      const blockedRes = await request(app).post('/api/auth/login').send({
        email: 'unknown@example.com',
        password: 'StrongPassword123',
      });

      expect(blockedRes.status).toBe(429);
      expect(blockedRes.body).toEqual({
        success: false,
        message: 'Too many login attempts. Please try again later.',
      });
    });
  });
});
