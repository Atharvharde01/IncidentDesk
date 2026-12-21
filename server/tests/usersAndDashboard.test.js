import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import mongoose from 'mongoose';
import request from 'supertest';
import app from '../src/app.js';
import Incident from '../src/models/Incident.js';
import User from '../src/models/User.js';
import { generateToken } from '../src/utils/generateToken.js';
import { MAX_ASSIGNEE_LIMIT } from '../src/services/userService.js';

const TEST_JWT_SECRET = 'test-secret-key-with-sufficient-entropy-for-m4-dashboard-testing-123456';

describe('Assignee Users & Dashboard Summary APIs', () => {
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
      name: 'Atharv',
      email: 'atharv@example.com',
      passwordHash: 'hidden-bcrypt-hash',
    };
    authToken = generateToken(currentUser._id).accessToken;

    vi.spyOn(User, 'findById').mockResolvedValue(currentUser);
  });

  afterEach(() => {
    process.env.JWT_SECRET = originalJwtSecret;
    process.env.JWT_EXPIRES_IN = originalJwtExpiresIn;
    process.env.NODE_ENV = originalNodeEnv;
  });

  describe('GET /api/users/assignees', () => {
    it('rejects unauthenticated requests with HTTP 401', async () => {
      const response = await request(app).get('/api/users/assignees');

      expect(response.status).toBe(401);
      expect(response.body.success).toBe(false);
    });

    it('returns sanitized assignees ordered alphabetically by name without passwordHash', async () => {
      const aliceId = new mongoose.Types.ObjectId();
      const bobId = new mongoose.Types.ObjectId();

      const chain = {
        select: vi.fn().mockReturnThis(),
        sort: vi.fn().mockReturnThis(),
        limit: vi.fn().mockReturnThis(),
        lean: vi.fn().mockResolvedValue([
          { _id: aliceId, name: 'Alice', email: 'alice@example.com', passwordHash: 'secret1' },
          { _id: bobId, name: 'Bob', email: 'bob@example.com', passwordHash: 'secret2' },
        ]),
      };
      const findSpy = vi.spyOn(User, 'find').mockReturnValue(chain);

      const response = await request(app)
        .get('/api/users/assignees')
        .set('Authorization', `Bearer ${authToken}`);

      expect(response.status).toBe(200);
      expect(findSpy).toHaveBeenCalledWith({});
      expect(chain.select).toHaveBeenCalledWith('name email');
      expect(chain.sort).toHaveBeenCalledWith({ name: 1 });
      expect(chain.limit).toHaveBeenCalledWith(MAX_ASSIGNEE_LIMIT);
      expect(response.body).toEqual({
        success: true,
        data: {
          users: [
            { id: String(aliceId), name: 'Alice', email: 'alice@example.com' },
            { id: String(bobId), name: 'Bob', email: 'bob@example.com' },
          ],
        },
      });
      expect(JSON.stringify(response.body)).not.toContain('passwordHash');
      expect(JSON.stringify(response.body)).not.toContain('secret1');
    });
  });

  describe('GET /api/dashboard/summary', () => {
    it('rejects unauthenticated requests with HTTP 401', async () => {
      const response = await request(app).get('/api/dashboard/summary');

      expect(response.status).toBe(401);
      expect(response.body.success).toBe(false);
    });

    it('returns accurate workspace incident counts computed via MongoDB aggregation', async () => {
      const aggregateSpy = vi.spyOn(Incident, 'aggregate').mockResolvedValue([
        {
          _id: null,
          totalIncidents: 12,
          openIncidents: 4,
          investigatingIncidents: 3,
          criticalIncidents: 2,
          resolvedIncidents: 3,
          closedIncidents: 2,
        },
      ]);

      const response = await request(app)
        .get('/api/dashboard/summary')
        .set('Authorization', `Bearer ${authToken}`);

      expect(response.status).toBe(200);
      expect(aggregateSpy).toHaveBeenCalledTimes(1);
      expect(response.body).toEqual({
        success: true,
        data: {
          summary: {
            totalIncidents: 12,
            openIncidents: 4,
            investigatingIncidents: 3,
            criticalIncidents: 2,
            resolvedIncidents: 3,
            closedIncidents: 2,
          },
        },
      });
    });

    it('returns zeroed metrics when the incidents collection is empty', async () => {
      vi.spyOn(Incident, 'aggregate').mockResolvedValue([]);

      const response = await request(app)
        .get('/api/dashboard/summary')
        .set('Authorization', `Bearer ${authToken}`);

      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        success: true,
        data: {
          summary: {
            totalIncidents: 0,
            openIncidents: 0,
            investigatingIncidents: 0,
            criticalIncidents: 0,
            resolvedIncidents: 0,
            closedIncidents: 0,
          },
        },
      });
    });
  });
});
