import { describe, it, expect } from 'vitest';
import { validateEnv } from '../src/config/env.js';

const validEnv = {
  PORT: '5000',
  NODE_ENV: 'development',
  CLIENT_URL: 'http://localhost:5173',
  MONGODB_URI: 'mongodb+srv://user:pass@cluster0.example.mongodb.net/incidentdesk_db',
  JWT_SECRET: '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',
  JWT_EXPIRES_IN: '1h',
};

describe('Environment Configuration Validation', () => {
  it('accepts valid environment configuration', () => {
    const config = validateEnv(validEnv);

    expect(config).toEqual({
      port: 5000,
      nodeEnv: 'development',
      clientUrl: 'http://localhost:5173',
      trustProxyHops: 0,
      mongodbUri: validEnv.MONGODB_URI,
      jwtSecret: validEnv.JWT_SECRET,
      jwtExpiresIn: '1h',
      jwtExpiresInSeconds: 3600,
    });
  });

  it('normalizes trailing slashes in CLIENT_URL and defaults trustProxyHops to 1 in production', () => {
    const config = validateEnv({
      ...validEnv,
      NODE_ENV: 'production',
      PORT: '10000',
      CLIENT_URL: 'https://incidentdesk.vercel.app/',
    });

    expect(config.port).toBe(10000);
    expect(config.clientUrl).toBe('https://incidentdesk.vercel.app');
    expect(config.trustProxyHops).toBe(1);

    expect(validateEnv({ ...validEnv, TRUST_PROXY_HOPS: '2' }).trustProxyHops).toBe(2);
    expect(() => validateEnv({ ...validEnv, TRUST_PROXY_HOPS: 'true' })).toThrow(
      /TRUST_PROXY_HOPS must be a valid integer/
    );
    expect(() => validateEnv({ ...validEnv, TRUST_PROXY_HOPS: '9' })).toThrow(
      /TRUST_PROXY_HOPS must be a valid integer/
    );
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

  it('requires JWT_SECRET with at least 32 characters and never leaks its value', () => {
    expect(() => validateEnv({ ...validEnv, JWT_SECRET: '' })).toThrow(/JWT_SECRET is required/);
    expect(() =>
      validateEnv({ ...validEnv, JWT_SECRET: '<generate-at-least-32-char-random-secret>' })
    ).toThrow(/JWT_SECRET contains unreplaced placeholder/);

    const shortSecret = 'too-short-secret-value';
    let caught;
    try {
      validateEnv({ ...validEnv, JWT_SECRET: shortSecret });
    } catch (error) {
      caught = error;
    }

    expect(caught).toBeDefined();
    expect(caught.message).toMatch(/at least 32 characters/);
    expect(caught.message).not.toContain(shortSecret);
  });

  it('defaults JWT_EXPIRES_IN to 1h when omitted and validates duration formats', () => {
    const withoutExpiry = { ...validEnv };
    delete withoutExpiry.JWT_EXPIRES_IN;
    const defaultConfig = validateEnv(withoutExpiry);

    expect(defaultConfig.jwtExpiresIn).toBe('1h');
    expect(defaultConfig.jwtExpiresInSeconds).toBe(3600);

    expect(validateEnv({ ...validEnv, JWT_EXPIRES_IN: '15m' }).jwtExpiresInSeconds).toBe(900);
    expect(validateEnv({ ...validEnv, JWT_EXPIRES_IN: '1d' }).jwtExpiresInSeconds).toBe(86400);

    for (const invalidExpiry of ['0', '-1h', 'never', '30d', 'abc', '1.5h']) {
      expect(() => validateEnv({ ...validEnv, JWT_EXPIRES_IN: invalidExpiry })).toThrow(
        /JWT_EXPIRES_IN must be a valid positive duration/
      );
    }
  });

  it('validates optional Resend email settings when provided without exposing RESEND_API_KEY', () => {
    expect(() =>
      validateEnv({
        ...validEnv,
        RESEND_API_KEY: 're_test_valid_key_1234567890',
        MAIL_FROM: 'IncidentDesk <onboarding@resend.dev>',
      })
    ).not.toThrow();

    expect(() =>
      validateEnv({
        ...validEnv,
        RESEND_API_KEY: 're_test_valid_key_1234567890',
        MAIL_FROM: 'onboarding@resend.dev',
      })
    ).not.toThrow();

    expect(() =>
      validateEnv({
        ...validEnv,
        RESEND_API_KEY: 're_test_valid_key_1234567890',
        MAIL_FROM: '',
      })
    ).toThrow(/MAIL_FROM is required/);

    expect(() =>
      validateEnv({
        ...validEnv,
        RESEND_API_KEY: '',
        MAIL_FROM: 'IncidentDesk <onboarding@resend.dev>',
      })
    ).toThrow(/RESEND_API_KEY is required/);

    expect(() =>
      validateEnv({
        ...validEnv,
        RESEND_API_KEY: 're_test_valid_key_1234567890',
        MAIL_FROM: 'invalid-email',
      })
    ).toThrow(/MAIL_FROM must be a valid email address/);

    const fakeSecretKey = 'invalid-secret-resend-key-do-not-leak';
    let caught;
    try {
      validateEnv({
        ...validEnv,
        RESEND_API_KEY: fakeSecretKey,
        MAIL_FROM: 'IncidentDesk <onboarding@resend.dev>',
      });
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeDefined();
    expect(caught.message).toMatch(/RESEND_API_KEY must be a valid Resend API key/);
    expect(caught.message).not.toContain(fakeSecretKey);
  });
});
