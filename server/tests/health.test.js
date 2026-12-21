import { describe, it, expect, afterEach } from 'vitest';
import mongoose from 'mongoose';
import request from 'supertest';
import app from '../src/app.js';

const setReadyState = (state) => {
  Object.defineProperty(mongoose.connection, 'readyState', {
    value: state,
    configurable: true,
    writable: true,
  });
};

describe('IncidentDesk API Health & Routing', () => {
  const originalReadyState = mongoose.connection.readyState;

  afterEach(() => {
    setReadyState(originalReadyState);
  });

  it('GET /api/health returns HTTP 200 with expected liveness payload', async () => {
    const response = await request(app).get('/api/health');

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.message).toBe('IncidentDesk API is running');
    expect(response.body.timestamp).toBeDefined();
    expect(Number.isNaN(Date.parse(response.body.timestamp))).toBe(false);
  });

  it('GET /api/health/ready returns HTTP 200 when MongoDB is connected', async () => {
    setReadyState(1);

    const response = await request(app).get('/api/health/ready');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      success: true,
      message: 'Application and database are ready',
      database: 'connected',
    });
  });

  it('GET /api/health/ready returns HTTP 503 when MongoDB is disconnected', async () => {
    setReadyState(0);

    const response = await request(app).get('/api/health/ready');

    expect(response.status).toBe(503);
    expect(response.body).toEqual({
      success: false,
      message: 'Database is not ready',
      database: 'disconnected',
    });
  });

  it('returns HTTP 404 for unknown API routes', async () => {
    const response = await request(app).get('/api/non-existent-route');

    expect(response.status).toBe(404);
    expect(response.body.success).toBe(false);
    expect(response.body.message).toContain('Route not found');
  });
});
