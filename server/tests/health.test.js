import { describe, it, expect } from 'vitest';
import request from 'supertest';
import app from '../src/app.js';

describe('IncidentDesk API Health & Routing', () => {
  it('GET /api/health returns HTTP 200 with expected status payload', async () => {
    const response = await request(app).get('/api/health');

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.message).toBe('IncidentDesk API is running');
    expect(response.body.timestamp).toBeDefined();
    expect(Number.isNaN(Date.parse(response.body.timestamp))).toBe(false);
  });

  it('returns HTTP 404 for unknown API routes', async () => {
    const response = await request(app).get('/api/non-existent-route');

    expect(response.status).toBe(404);
    expect(response.body.success).toBe(false);
    expect(response.body.message).toContain('Route not found');
  });
});
