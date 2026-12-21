import { describe, it, expect } from 'vitest';
import { validateEnv } from '../src/config/env.js';

const validEnv = {
  PORT: '5000',
  NODE_ENV: 'development',
  CLIENT_URL: 'http://localhost:5173',
  MONGODB_URI: 'mongodb+srv://user:pass@cluster0.example.mongodb.net/incidentdesk_db',
};

describe('Environment Configuration Validation', () => {
  it('accepts valid environment configuration', () => {
    const config = validateEnv(validEnv);

    expect(config).toEqual({
      port: 5000,
      nodeEnv: 'development',
      clientUrl: 'http://localhost:5173',
      mongodbUri: validEnv.MONGODB_URI,
    });
  });

  it('accepts standard mongodb:// protocol', () => {
    const config = validateEnv({
      ...validEnv,
      MONGODB_URI: 'mongodb://127.0.0.1:27017/incidentdesk_db',
    });

    expect(config.mongodbUri).toBe('mongodb://127.0.0.1:27017/incidentdesk_db');
  });

  it('throws when MONGODB_URI is missing', () => {
    expect(() => validateEnv({ ...validEnv, MONGODB_URI: '' })).toThrow(/MONGODB_URI is required/);
  });

  it('rejects invalid MONGODB_URI protocols without exposing the value', () => {
    const fakeSecretUri = 'https://secret-user:secret-pass@example.com/db';
    let caught;

    try {
      validateEnv({ ...validEnv, MONGODB_URI: fakeSecretUri });
    } catch (error) {
      caught = error;
    }

    expect(caught).toBeDefined();
    expect(caught.message).toMatch(/mongodb:\/\/ or mongodb\+srv:\/\//);
    expect(caught.message).not.toContain('secret-pass');
  });

  it('rejects unreplaced placeholder strings in MONGODB_URI', () => {
    expect(() =>
      validateEnv({
        ...validEnv,
        MONGODB_URI: 'mongodb+srv://<username>:<password>@cluster.mongodb.net/incidentdesk_db',
      })
    ).toThrow(/unreplaced placeholder/);
  });

  it('rejects invalid PORT values', () => {
    expect(() => validateEnv({ ...validEnv, PORT: 'abc' })).toThrow(/PORT must be a valid integer/);
    expect(() => validateEnv({ ...validEnv, PORT: '0' })).toThrow(/PORT must be a valid integer/);
    expect(() => validateEnv({ ...validEnv, PORT: '70000' })).toThrow(
      /PORT must be a valid integer/
    );
  });

  it('rejects unsupported NODE_ENV values', () => {
    expect(() => validateEnv({ ...validEnv, NODE_ENV: 'staging' })).toThrow(
      /NODE_ENV must be one of/
    );
  });

  it('rejects missing or invalid CLIENT_URL values', () => {
    expect(() => validateEnv({ ...validEnv, CLIENT_URL: '' })).toThrow(/CLIENT_URL is required/);
    expect(() => validateEnv({ ...validEnv, CLIENT_URL: 'not-a-url' })).toThrow(
      /CLIENT_URL must be a valid URL/
    );
  });
});
