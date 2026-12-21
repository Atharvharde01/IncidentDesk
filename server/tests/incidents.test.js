import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import mongoose from 'mongoose';
import request from 'supertest';
import app from '../src/app.js';
import Incident from '../src/models/Incident.js';
import User from '../src/models/User.js';
import { generateToken } from '../src/utils/generateToken.js';
import { createIncident as createIncidentService } from '../src/services/incidentService.js';

const TEST_JWT_SECRET = 'test-secret-key-with-sufficient-entropy-for-m4-incidents-testing-123456';

const createMockUser = (name, email) => ({
  _id: new mongoose.Types.ObjectId(),
  name,
  email,
  passwordHash: 'secret-bcrypt-hash-must-never-leak',
});

const createMockIncidentDoc = (overrides = {}) => {
  const doc = {
    _id: new mongoose.Types.ObjectId(),
    title: 'Payment API returning HTTP 500',
    description: 'Payment requests are failing intermittently in production.',
    affectedService: 'Payment Service',
    environment: 'Production',
    severity: 'Critical',
    status: 'Open',
    assignedTo: null,
    createdBy: new mongoose.Types.ObjectId(),
    resolutionNotes: '',
    resolvedAt: null,
    closedAt: null,
    createdAt: new Date('2026-12-21T10:00:00.000Z'),
    updatedAt: new Date('2026-12-21T10:00:00.000Z'),
    ...overrides,
  };

  doc.save = vi.fn().mockResolvedValue(doc);
  doc.populate = vi.fn(async () => doc);
  return doc;
};

describe('Incident Management APIs (/api/incidents)', () => {
  const originalJwtSecret = process.env.JWT_SECRET;
  const originalJwtExpiresIn = process.env.JWT_EXPIRES_IN;
  const originalNodeEnv = process.env.NODE_ENV;

  let creator;
  let assignee;
  let otherUser;
  let creatorToken;
  let assigneeToken;
  let otherToken;

  const mockAuthUsers = () => {
    const usersById = new Map([
      [String(creator._id), creator],
      [String(assignee._id), assignee],
      [String(otherUser._id), otherUser],
    ]);

    vi.spyOn(User, 'findById').mockImplementation(async (id) => usersById.get(String(id)) || null);
  };

  beforeEach(() => {
    vi.restoreAllMocks();
    process.env.JWT_SECRET = TEST_JWT_SECRET;
    process.env.JWT_EXPIRES_IN = '1h';
    process.env.NODE_ENV = 'test';

    creator = createMockUser('Atharv', 'atharv@example.com');
    assignee = createMockUser('Dev Two', 'dev2@example.com');
    otherUser = createMockUser('Other User', 'other@example.com');

    creatorToken = generateToken(creator._id).accessToken;
    assigneeToken = generateToken(assignee._id).accessToken;
    otherToken = generateToken(otherUser._id).accessToken;

    mockAuthUsers();
  });

  afterEach(() => {
    process.env.JWT_SECRET = originalJwtSecret;
    process.env.JWT_EXPIRES_IN = originalJwtExpiresIn;
    process.env.NODE_ENV = originalNodeEnv;
  });

  describe('Authentication Protection Across All Incident Routes', () => {
    it('rejects unauthenticated requests on every incident endpoint with HTTP 401', async () => {
      const incidentId = new mongoose.Types.ObjectId();

      const responses = await Promise.all([
        request(app).post('/api/incidents').send({}),
        request(app).get('/api/incidents'),
        request(app).get(`/api/incidents/${incidentId}`),
        request(app).patch(`/api/incidents/${incidentId}`).send({ title: 'Updated' }),
        request(app).patch(`/api/incidents/${incidentId}/status`).send({ status: 'Investigating' }),
        request(app).delete(`/api/incidents/${incidentId}`),
      ]);

      for (const res of responses) {
        expect(res.status).toBe(401);
        expect(res.body.success).toBe(false);
      }
    });
  });

  describe('POST /api/incidents (Create)', () => {
    it('creates a valid incident with createdBy derived from req.user and populated safe user fields', async () => {
      vi.spyOn(User, 'exists').mockResolvedValue({ _id: assignee._id });

      let persistedDoc;
      vi.spyOn(Incident, 'create').mockImplementation(async (payload) => {
        persistedDoc = payload;
        const created = createMockIncidentDoc({
          ...payload,
          createdBy: { _id: creator._id, name: creator.name, email: creator.email },
          assignedTo: { _id: assignee._id, name: assignee.name, email: assignee.email },
        });
        return created;
      });

      const response = await request(app)
        .post('/api/incidents')
        .set('Authorization', `Bearer ${creatorToken}`)
        .send({
          title: '  Payment API returning HTTP 500  ',
          description: '  Payment requests are failing.  ',
          affectedService: '  Payment Service  ',
          environment: 'Production',
          severity: 'Critical',
          assignedTo: String(assignee._id),
        });

      expect(response.status).toBe(201);
      expect(response.body.success).toBe(true);
      expect(response.body.message).toBe('Incident created successfully');
      expect(persistedDoc.createdBy).toBe(String(creator._id));
      expect(persistedDoc.status).toBe('Open');
      expect(persistedDoc.resolvedAt).toBeNull();
      expect(persistedDoc.closedAt).toBeNull();

      expect(response.body.data.incident).toEqual(
        expect.objectContaining({
          title: 'Payment API returning HTTP 500',
          description: 'Payment requests are failing.',
          affectedService: 'Payment Service',
          environment: 'Production',
          severity: 'Critical',
          status: 'Open',
          createdBy: {
            id: String(creator._id),
            name: creator.name,
            email: creator.email,
          },
          assignedTo: {
            id: String(assignee._id),
            name: assignee.name,
            email: assignee.email,
          },
          resolvedAt: null,
          closedAt: null,
        })
      );
      expect(JSON.stringify(response.body)).not.toContain('passwordHash');
    });

    it('rejects missing title, missing description, invalid severity, and invalid environment', async () => {
      const missingTitle = await request(app)
        .post('/api/incidents')
        .set('Authorization', `Bearer ${creatorToken}`)
        .send({
          description: 'Failure description',
          affectedService: 'Payment Service',
        });
      expect(missingTitle.status).toBe(400);
      expect(missingTitle.body.errors).toContainEqual(expect.objectContaining({ field: 'title' }));

      const missingDesc = await request(app)
        .post('/api/incidents')
        .set('Authorization', `Bearer ${creatorToken}`)
        .send({
          title: 'Payment outage',
          affectedService: 'Payment Service',
        });
      expect(missingDesc.status).toBe(400);
      expect(missingDesc.body.errors).toContainEqual(
        expect.objectContaining({ field: 'description' })
      );

      const badEnums = await request(app)
        .post('/api/incidents')
        .set('Authorization', `Bearer ${creatorToken}`)
        .send({
          title: 'Payment outage',
          description: 'Requests failing',
          affectedService: 'Payment Service',
          severity: 'Blocker',
          environment: 'QA',
        });
      expect(badEnums.status).toBe(400);
      expect(badEnums.body.errors).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ field: 'severity' }),
          expect.objectContaining({ field: 'environment' }),
        ])
      );
    });

    it('rejects malformed or nonexistent assignedTo users', async () => {
      const badIdRes = await request(app)
        .post('/api/incidents')
        .set('Authorization', `Bearer ${creatorToken}`)
        .send({
          title: 'Payment outage',
          description: 'Requests failing',
          affectedService: 'Payment Service',
          assignedTo: 'not-an-objectid',
        });
      expect(badIdRes.status).toBe(400);

      vi.spyOn(User, 'exists').mockResolvedValue(null);
      const missingUserRes = await request(app)
        .post('/api/incidents')
        .set('Authorization', `Bearer ${creatorToken}`)
        .send({
          title: 'Payment outage',
          description: 'Requests failing',
          affectedService: 'Payment Service',
          assignedTo: String(new mongoose.Types.ObjectId()),
        });
      expect(missingUserRes.status).toBe(400);
      expect(missingUserRes.body.message).toBe('Assigned user does not exist');
    });

    it('rejects protected fields on HTTP create and ignores extra fields in service layer', async () => {
      const protectedRes = await request(app)
        .post('/api/incidents')
        .set('Authorization', `Bearer ${creatorToken}`)
        .send({
          title: 'Payment outage',
          description: 'Requests failing',
          affectedService: 'Payment Service',
          createdBy: String(otherUser._id),
          status: 'Closed',
          resolvedAt: new Date().toISOString(),
        });

      expect(protectedRes.status).toBe(400);
      expect(protectedRes.body.errors).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ field: 'createdBy' }),
          expect.objectContaining({ field: 'status' }),
          expect.objectContaining({ field: 'resolvedAt' }),
        ])
      );

      let persisted;
      vi.spyOn(Incident, 'create').mockImplementation(async (doc) => {
        persisted = doc;
        return createMockIncidentDoc(doc);
      });

      await createIncidentService(
        {
          title: 'Service check',
          description: 'Direct service test',
          affectedService: 'Auth Service',
          createdBy: String(otherUser._id),
          status: 'Closed',
          resolvedAt: new Date(),
          closedAt: new Date(),
        },
        { id: String(creator._id) }
      );

      expect(persisted.createdBy).toBe(String(creator._id));
      expect(persisted.status).toBe('Open');
      expect(persisted.resolvedAt).toBeNull();
      expect(persisted.closedAt).toBeNull();
    });
  });

  describe('GET /api/incidents & GET /api/incidents/:id (Read, Filter, Search, Pagination)', () => {
    const setupFindChain = (docs, totalCount = docs.length) => {
      const chain = {
        sort: vi.fn().mockReturnThis(),
        skip: vi.fn().mockReturnThis(),
        limit: vi.fn().mockReturnThis(),
        populate: vi.fn().mockReturnThis(),
        lean: vi.fn().mockResolvedValue(docs),
      };
      const findSpy = vi.spyOn(Incident, 'find').mockReturnValue(chain);
      const countSpy = vi.spyOn(Incident, 'countDocuments').mockResolvedValue(totalCount);
      return { chain, findSpy, countSpy };
    };

    it('lists incidents with default pagination, descending sort, and safe population', async () => {
      const incident = createMockIncidentDoc({
        createdBy: {
          _id: creator._id,
          name: creator.name,
          email: creator.email,
          passwordHash: 'never-expose',
        },
        assignedTo: {
          _id: assignee._id,
          name: assignee.name,
          email: assignee.email,
          passwordHash: 'never-expose',
        },
      });
      const { chain, findSpy } = setupFindChain([incident], 1);

      const response = await request(app)
        .get('/api/incidents')
        .set('Authorization', `Bearer ${otherToken}`);

      expect(response.status).toBe(200);
      expect(findSpy).toHaveBeenCalledWith({});
      expect(chain.sort).toHaveBeenCalledWith({ createdAt: -1 });
      expect(chain.skip).toHaveBeenCalledWith(0);
      expect(chain.limit).toHaveBeenCalledWith(10);
      expect(chain.populate).toHaveBeenCalledWith('createdBy', 'name email');
      expect(chain.populate).toHaveBeenCalledWith('assignedTo', 'name email');
      expect(response.body.data.pagination).toEqual({
        page: 1,
        limit: 10,
        total: 1,
        totalPages: 1,
      });
      expect(response.body.data.incidents).toHaveLength(1);
      expect(JSON.stringify(response.body)).not.toContain('passwordHash');
      expect(JSON.stringify(response.body)).not.toContain('never-expose');
    });

    it('supports multiple filters, safe regex-escaped search, pagination, and ascending sort', async () => {
      const { chain, findSpy, countSpy } = setupFindChain([], 25);

      const response = await request(app)
        .get('/api/incidents')
        .set('Authorization', `Bearer ${creatorToken}`)
        .query({
          status: 'Open',
          severity: 'Critical',
          environment: 'Production',
          assignedTo: String(assignee._id),
          createdBy: String(creator._id),
          search: 'Payment (v2).*',
          page: '2',
          limit: '5',
          sort: 'asc',
        });

      expect(response.status).toBe(200);
      const passedFilter = findSpy.mock.calls[0][0];
      expect(passedFilter.status).toBe('Open');
      expect(passedFilter.severity).toBe('Critical');
      expect(passedFilter.environment).toBe('Production');
      expect(passedFilter.assignedTo).toBe(String(assignee._id));
      expect(passedFilter.createdBy).toBe(String(creator._id));
      expect(passedFilter.$or).toHaveLength(3);
      expect(passedFilter.$or[0].title).toBeInstanceOf(RegExp);
      expect(passedFilter.$or[0].title.source).toBe('Payment \\(v2\\)\\.\\*');
      expect(passedFilter.$or[0].title.flags).toBe('i');
      expect(countSpy).toHaveBeenCalledWith(passedFilter);
      expect(chain.sort).toHaveBeenCalledWith({ createdAt: 1 });
      expect(chain.skip).toHaveBeenCalledWith(5);
      expect(chain.limit).toHaveBeenCalledWith(5);
      expect(response.body.data.pagination).toEqual({
        page: 2,
        limit: 5,
        total: 25,
        totalPages: 5,
      });
    });

    it('rejects pagination limits above 100 and oversized search queries', async () => {
      const badLimit = await request(app)
        .get('/api/incidents?limit=101')
        .set('Authorization', `Bearer ${creatorToken}`);
      expect(badLimit.status).toBe(400);

      const longSearch = await request(app)
        .get(`/api/incidents?search=${'a'.repeat(101)}`)
        .set('Authorization', `Bearer ${creatorToken}`);
      expect(longSearch.status).toBe(400);
    });

    it('retrieves a single incident by ID and rejects invalid ObjectId or missing incident', async () => {
      const incident = createMockIncidentDoc({
        createdBy: { _id: creator._id, name: creator.name, email: creator.email },
        assignedTo: null,
      });
      const detailChain = {
        populate: vi.fn().mockReturnThis(),
        lean: vi.fn().mockResolvedValue(incident),
      };
      vi.spyOn(Incident, 'findById').mockReturnValueOnce(detailChain);

      const okRes = await request(app)
        .get(`/api/incidents/${incident._id}`)
        .set('Authorization', `Bearer ${otherToken}`);
      expect(okRes.status).toBe(200);
      expect(okRes.body.data.incident.id).toBe(String(incident._id));

      const invalidIdRes = await request(app)
        .get('/api/incidents/not-a-valid-id')
        .set('Authorization', `Bearer ${creatorToken}`);
      expect(invalidIdRes.status).toBe(400);

      const missingChain = {
        populate: vi.fn().mockReturnThis(),
        lean: vi.fn().mockResolvedValue(null),
      };
      vi.spyOn(Incident, 'findById').mockReturnValueOnce(missingChain);
      const notFoundRes = await request(app)
        .get(`/api/incidents/${new mongoose.Types.ObjectId()}`)
        .set('Authorization', `Bearer ${creatorToken}`);
      expect(notFoundRes.status).toBe(404);
      expect(notFoundRes.body.message).toBe('Incident not found');
    });
  });

  describe('PATCH /api/incidents/:id (Update Details & Assignment)', () => {
    it('allows the creator to update editable metadata and reassign a valid user', async () => {
      const incident = createMockIncidentDoc({
        createdBy: creator._id,
        status: 'Open',
      });
      vi.spyOn(Incident, 'findById').mockResolvedValue(incident);
      vi.spyOn(User, 'exists').mockResolvedValue({ _id: assignee._id });

      const response = await request(app)
        .patch(`/api/incidents/${incident._id}`)
        .set('Authorization', `Bearer ${creatorToken}`)
        .send({
          title: 'Payment gateway timeout in EU',
          severity: 'High',
          assignedTo: String(assignee._id),
        });

      expect(response.status).toBe(200);
      expect(incident.save).toHaveBeenCalledTimes(1);
      expect(incident.title).toBe('Payment gateway timeout in EU');
      expect(incident.severity).toBe('High');
      expect(incident.assignedTo).toBe(String(assignee._id));
    });

    it('forbids non-creators and assigned developers from editing creator-only metadata', async () => {
      const incident = createMockIncidentDoc({
        createdBy: creator._id,
        assignedTo: assignee._id,
        status: 'Open',
      });
      vi.spyOn(Incident, 'findById').mockResolvedValue(incident);

      const otherRes = await request(app)
        .patch(`/api/incidents/${incident._id}`)
        .set('Authorization', `Bearer ${otherToken}`)
        .send({ title: 'Unauthorized edit' });
      expect(otherRes.status).toBe(403);

      const assigneeRes = await request(app)
        .patch(`/api/incidents/${incident._id}`)
        .set('Authorization', `Bearer ${assigneeToken}`)
        .send({ severity: 'Low' });
      expect(assigneeRes.status).toBe(403);
      expect(incident.save).not.toHaveBeenCalled();
    });

    it('rejects invalid assignedTo and blocks editing Resolved or Closed incidents', async () => {
      const openIncident = createMockIncidentDoc({ createdBy: creator._id, status: 'Open' });
      vi.spyOn(Incident, 'findById').mockResolvedValueOnce(openIncident);
      vi.spyOn(User, 'exists').mockResolvedValueOnce(null);

      const missingAssigneeRes = await request(app)
        .patch(`/api/incidents/${openIncident._id}`)
        .set('Authorization', `Bearer ${creatorToken}`)
        .send({ assignedTo: String(new mongoose.Types.ObjectId()) });
      expect(missingAssigneeRes.status).toBe(400);

      for (const lockedStatus of ['Resolved', 'Closed']) {
        const lockedIncident = createMockIncidentDoc({
          createdBy: creator._id,
          status: lockedStatus,
        });
        vi.spyOn(Incident, 'findById').mockResolvedValueOnce(lockedIncident);

        const res = await request(app)
          .patch(`/api/incidents/${lockedIncident._id}`)
          .set('Authorization', `Bearer ${creatorToken}`)
          .send({ title: 'Late edit attempt' });

        expect(res.status).toBe(409);
        expect(lockedIncident.save).not.toHaveBeenCalled();
      }
    });

    it('rejects mass assignment of protected fields and empty PATCH bodies', async () => {
      const incidentId = new mongoose.Types.ObjectId();

      const massAssignRes = await request(app)
        .patch(`/api/incidents/${incidentId}`)
        .set('Authorization', `Bearer ${creatorToken}`)
        .send({
          title: 'Valid title',
          status: 'Closed',
          createdBy: String(otherUser._id),
          resolvedAt: new Date().toISOString(),
          closedAt: new Date().toISOString(),
          passwordHash: 'evil',
        });

      expect(massAssignRes.status).toBe(400);
      expect(massAssignRes.body.errors).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ field: 'status' }),
          expect.objectContaining({ field: 'createdBy' }),
          expect.objectContaining({ field: 'resolvedAt' }),
          expect.objectContaining({ field: 'closedAt' }),
          expect.objectContaining({ field: 'passwordHash' }),
        ])
      );

      const emptyRes = await request(app)
        .patch(`/api/incidents/${incidentId}`)
        .set('Authorization', `Bearer ${creatorToken}`)
        .send({});
      expect(emptyRes.status).toBe(400);
    });
  });

  describe('PATCH /api/incidents/:id/status (Lifecycle Transitions)', () => {
    it('allows Open -> Investigating -> Resolved -> Closed with server-managed timestamps', async () => {
      const incident = createMockIncidentDoc({
        createdBy: creator._id,
        assignedTo: assignee._id,
        status: 'Open',
      });
      vi.spyOn(Incident, 'findById').mockResolvedValue(incident);

      // Open -> Investigating (by assigned developer)
      const investigatingRes = await request(app)
        .patch(`/api/incidents/${incident._id}/status`)
        .set('Authorization', `Bearer ${assigneeToken}`)
        .send({ status: 'Investigating' });

      expect(investigatingRes.status).toBe(200);
      expect(incident.status).toBe('Investigating');
      expect(incident.resolvedAt).toBeNull();
      expect(incident.closedAt).toBeNull();

      // Investigating -> Resolved (by assigned developer with resolutionNotes)
      const resolvedRes = await request(app)
        .patch(`/api/incidents/${incident._id}/status`)
        .set('Authorization', `Bearer ${assigneeToken}`)
        .send({
          status: 'Resolved',
          resolutionNotes: 'Payment gateway configuration fixed.',
        });

      expect(resolvedRes.status).toBe(200);
      expect(incident.status).toBe('Resolved');
      expect(incident.resolutionNotes).toBe('Payment gateway configuration fixed.');
      expect(incident.resolvedAt).toBeInstanceOf(Date);
      expect(incident.closedAt).toBeNull();
      const recordedResolvedAt = incident.resolvedAt;

      // Resolved -> Closed (by creator) preserves resolvedAt and sets closedAt
      const closedRes = await request(app)
        .patch(`/api/incidents/${incident._id}/status`)
        .set('Authorization', `Bearer ${creatorToken}`)
        .send({ status: 'Closed' });

      expect(closedRes.status).toBe(200);
      expect(incident.status).toBe('Closed');
      expect(incident.resolvedAt).toBe(recordedResolvedAt);
      expect(incident.closedAt).toBeInstanceOf(Date);
    });

    it('rejects invalid status transitions including skipping states and reopening Closed incidents', async () => {
      const invalidTransitions = [
        ['Open', 'Resolved', { resolutionNotes: 'Skipped investigating' }],
        ['Open', 'Closed', {}],
        ['Investigating', 'Closed', {}],
        ['Investigating', 'Open', {}],
        ['Resolved', 'Open', {}],
        ['Resolved', 'Investigating', {}],
        ['Closed', 'Open', {}],
        ['Closed', 'Investigating', {}],
        ['Closed', 'Resolved', { resolutionNotes: 'Reopen attempt' }],
      ];

      for (const [fromStatus, toStatus, extra] of invalidTransitions) {
        const incident = createMockIncidentDoc({
          createdBy: creator._id,
          status: fromStatus,
        });
        vi.spyOn(Incident, 'findById').mockResolvedValueOnce(incident);

        const res = await request(app)
          .patch(`/api/incidents/${incident._id}/status`)
          .set('Authorization', `Bearer ${creatorToken}`)
          .send({ status: toStatus, ...extra });

        expect(res.status).toBe(400);
        expect(incident.save).not.toHaveBeenCalled();
      }
    });

    it('requires non-empty resolutionNotes when transitioning to Resolved', async () => {
      const incident = createMockIncidentDoc({
        createdBy: creator._id,
        status: 'Investigating',
      });
      vi.spyOn(Incident, 'findById').mockResolvedValue(incident);

      const missingNotesRes = await request(app)
        .patch(`/api/incidents/${incident._id}/status`)
        .set('Authorization', `Bearer ${creatorToken}`)
        .send({ status: 'Resolved' });
      expect(missingNotesRes.status).toBe(400);

      const blankNotesRes = await request(app)
        .patch(`/api/incidents/${incident._id}/status`)
        .set('Authorization', `Bearer ${creatorToken}`)
        .send({ status: 'Resolved', resolutionNotes: '   ' });
      expect(blankNotesRes.status).toBe(400);
      expect(incident.save).not.toHaveBeenCalled();
    });

    it('rejects unauthorised status changes and prevents client timestamp manipulation', async () => {
      const incident = createMockIncidentDoc({
        createdBy: creator._id,
        assignedTo: assignee._id,
        status: 'Open',
      });
      vi.spyOn(Incident, 'findById').mockResolvedValue(incident);

      const unauthRes = await request(app)
        .patch(`/api/incidents/${incident._id}/status`)
        .set('Authorization', `Bearer ${otherToken}`)
        .send({ status: 'Investigating' });
      expect(unauthRes.status).toBe(403);

      const timestampRes = await request(app)
        .patch(`/api/incidents/${incident._id}/status`)
        .set('Authorization', `Bearer ${creatorToken}`)
        .send({
          status: 'Investigating',
          resolvedAt: '2020-01-01T00:00:00.000Z',
          closedAt: '2020-01-02T00:00:00.000Z',
        });
      expect(timestampRes.status).toBe(400);
      expect(incident.save).not.toHaveBeenCalled();
    });
  });

  describe('DELETE /api/incidents/:id (Delete)', () => {
    it('allows the creator to delete an Open incident', async () => {
      const incident = createMockIncidentDoc({
        createdBy: creator._id,
        status: 'Open',
      });
      vi.spyOn(Incident, 'findById').mockResolvedValue(incident);
      const deleteSpy = vi.spyOn(Incident, 'deleteOne').mockResolvedValue({ deletedCount: 1 });

      const response = await request(app)
        .delete(`/api/incidents/${incident._id}`)
        .set('Authorization', `Bearer ${creatorToken}`);

      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        success: true,
        message: 'Incident deleted successfully',
        data: { id: String(incident._id) },
      });
      expect(deleteSpy).toHaveBeenCalledWith({ _id: incident._id });
    });

    it('forbids non-creators and assigned developers from deleting an incident', async () => {
      const incident = createMockIncidentDoc({
        createdBy: creator._id,
        assignedTo: assignee._id,
        status: 'Open',
      });
      vi.spyOn(Incident, 'findById').mockResolvedValue(incident);
      const deleteSpy = vi.spyOn(Incident, 'deleteOne');

      const otherRes = await request(app)
        .delete(`/api/incidents/${incident._id}`)
        .set('Authorization', `Bearer ${otherToken}`);
      expect(otherRes.status).toBe(403);

      const assigneeRes = await request(app)
        .delete(`/api/incidents/${incident._id}`)
        .set('Authorization', `Bearer ${assigneeToken}`);
      expect(assigneeRes.status).toBe(403);
      expect(deleteSpy).not.toHaveBeenCalled();
    });

    it('rejects deleting Investigating, Resolved, or Closed incidents with HTTP 409', async () => {
      const deleteSpy = vi.spyOn(Incident, 'deleteOne');

      for (const status of ['Investigating', 'Resolved', 'Closed']) {
        const incident = createMockIncidentDoc({
          createdBy: creator._id,
          status,
        });
        vi.spyOn(Incident, 'findById').mockResolvedValueOnce(incident);

        const res = await request(app)
          .delete(`/api/incidents/${incident._id}`)
          .set('Authorization', `Bearer ${creatorToken}`);

        expect(res.status).toBe(409);
        expect(res.body.message).toBe('Only Open incidents can be deleted');
      }

      expect(deleteSpy).not.toHaveBeenCalled();
    });
  });
});
