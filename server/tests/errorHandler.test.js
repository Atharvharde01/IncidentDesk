import { describe, it, expect, afterEach } from 'vitest';
import express from 'express';
import request from 'supertest';
import { errorHandler } from '../src/middleware/errorHandler.js';
import AppError from '../src/utils/AppError.js';

const createErrorApp = (errorFactory) => {
  const testApp = express();
  testApp.get('/trigger', (_req, _res, next) => {
    next(errorFactory());
  });
  testApp.use(errorHandler);
  return testApp;
};

describe('AppError Validation', () => {
  it('accepts valid integer HTTP error status codes between 400 and 599', () => {
    const clientError = new AppError('Invalid request', 400, { field: 'title' });
    const serverError = new AppError('Database timeout', 503);

    expect(clientError.statusCode).toBe(400);
    expect(clientError.isOperational).toBe(true);
    expect(serverError.statusCode).toBe(503);
    expect(serverError.isOperational).toBe(false);
  });

  it('rejects invalid AppError status codes outside 400-599 or non-integers', () => {
    for (const invalidStatus of [200, 399, 600, 404.5, '400', NaN, null]) {
      expect(() => new AppError('Invalid status', invalidStatus)).toThrow(RangeError);
    }
  });
});

describe('Centralised Error Handler Middleware', () => {
  const originalNodeEnv = process.env.NODE_ENV;

  afterEach(() => {
    process.env.NODE_ENV = originalNodeEnv;
  });

  it('handles Mongoose ValidationError with HTTP 400 and field errors', async () => {
    const testApp = createErrorApp(() => {
      const err = new Error('Validation failed');
      err.name = 'ValidationError';
      err.errors = {
        title: { path: 'title', message: 'Incident title is required' },
      };
      return err;
    });

    const response = await request(testApp).get('/trigger');

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      success: false,
      message: 'Validation failed',
      errors: [{ field: 'title', message: 'Incident title is required' }],
    });
  });

  it('handles MongoDB duplicate key errors with HTTP 409', async () => {
    const testApp = createErrorApp(() => {
      const err = new Error('E11000 duplicate key error');
      err.code = 11000;
      err.keyPattern = { email: 1 };
      return err;
    });

    const response = await request(testApp).get('/trigger');

    expect(response.status).toBe(409);
    expect(response.body.success).toBe(false);
    expect(response.body.message).toContain('email');
  });

  it('handles Mongoose CastError (invalid ObjectId) with HTTP 400', async () => {
    const testApp = createErrorApp(() => {
      const err = new Error('Cast to ObjectId failed');
      err.name = 'CastError';
      err.path = '_id';
      return err;
    });

    const response = await request(testApp).get('/trigger');

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      success: false,
      message: 'Invalid _id format',
    });
  });

  it('handles MongoDB connection errors with HTTP 503 and a safe message', async () => {
    const testApp = createErrorApp(() => {
      const err = new Error('connect ECONNREFUSED internal-atlas-host:27017');
      err.name = 'MongooseServerSelectionError';
      return err;
    });

    const response = await request(testApp).get('/trigger');

    expect(response.status).toBe(503);
    expect(response.body).toEqual({
      success: false,
      message: 'Database service unavailable',
    });
  });

  it('returns safe client-facing messages for operational 400 AppError in production', async () => {
    process.env.NODE_ENV = 'production';
    const testApp = createErrorApp(() => new AppError('Incident title is invalid', 400));

    const response = await request(testApp).get('/trigger');

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      success: false,
      message: 'Incident title is invalid',
    });
    expect(response.body.stack).toBeUndefined();
  });

  it('hides sensitive AppError details in production for 4xx errors', async () => {
    process.env.NODE_ENV = 'production';
    const testApp = createErrorApp(
      () =>
        new AppError('Invalid request payload', 400, {
          internalQuery: 'db.users.find({ email })',
          clusterHost: 'cluster0.internal.mongodb.net',
        })
    );

    const response = await request(testApp).get('/trigger');

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      success: false,
      message: 'Invalid request payload',
    });
    expect(response.body.errors).toBeUndefined();
    expect(response.body.stack).toBeUndefined();
  });

  it('masks 500 AppError messages, details, and stacks in production even if marked operational', async () => {
    process.env.NODE_ENV = 'production';
    const testApp = createErrorApp(() => {
      const err = new AppError('Internal replica set write failure', 500, {
        node: 'shard-01.internal',
      });
      err.isOperational = true;
      return err;
    });

    const response = await request(testApp).get('/trigger');

    expect(response.status).toBe(500);
    expect(response.body).toEqual({
      success: false,
      message: 'Internal Server Error',
    });
    expect(response.body.errors).toBeUndefined();
    expect(response.body.stack).toBeUndefined();
  });

  it('masks generic unexpected 500 errors and omits stack traces in production', async () => {
    process.env.NODE_ENV = 'production';
    const testApp = createErrorApp(() => new Error('Sensitive internal failure detail'));

    const response = await request(testApp).get('/trigger');

    expect(response.status).toBe(500);
    expect(response.body).toEqual({
      success: false,
      message: 'Internal Server Error',
    });
    expect(response.body.stack).toBeUndefined();
  });

  it('preserves detailed error messages, details, and stack traces in development', async () => {
    process.env.NODE_ENV = 'development';
    const testApp = createErrorApp(
      () => new AppError('Detailed database failure', 500, { reason: 'pool exhausted' })
    );

    const response = await request(testApp).get('/trigger');

    expect(response.status).toBe(500);
    expect(response.body.success).toBe(false);
    expect(response.body.message).toBe('Detailed database failure');
    expect(response.body.errors).toEqual({ reason: 'pool exhausted' });
    expect(response.body.stack).toBeDefined();
  });
});
