import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it, expect, beforeEach } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { resetAuthRateLimiters } from '../src/routes/authRoutes.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SERVER_ROOT = path.resolve(__dirname, '..');

describe('Production Deployment Readiness (CORS, Trust Proxy, Rate Limiting, Vercel SPA)', () => {
  beforeEach(() => {
    resetAuthRateLimiters();
  });

  describe('Normalized Origin CORS Policy', () => {
    it('allows exact normalized Vercel origin in production even when CLIENT_URL has a trailing slash', async () => {
      const prodApp = createApp({
        rawEnv: {
          NODE_ENV: 'production',
          CLIENT_URL: 'https://incidentdesk.vercel.app/',
        },
      });

      const response = await request(prodApp)
        .get('/api/health')
        .set('Origin', 'https://incidentdesk.vercel.app');

      expect(response.status).toBe(200);
      expect(response.headers['access-control-allow-origin']).toBe(
        'https://incidentdesk.vercel.app'
      );
      expect(response.headers['access-control-allow-credentials']).toBe('true');
      expect(response.headers['access-control-allow-origin']).not.toBe('*');
    });

    it('rejects arbitrary, spoofing, and localhost origins in production without wildcard headers', async () => {
      const prodApp = createApp({
        rawEnv: {
          NODE_ENV: 'production',
          CLIENT_URL: 'https://incidentdesk.vercel.app',
        },
      });

      const untrustedOrigins = [
        'https://evil.example',
        'http://localhost:5173',
        'https://incidentdesk.vercel.app.evil.com',
        'http://incidentdesk.vercel.app',
      ];

      for (const origin of untrustedOrigins) {
        const res = await request(prodApp).get('/api/health').set('Origin', origin);
        expect(res.headers['access-control-allow-origin']).toBeUndefined();

        const preflight = await request(prodApp)
          .options('/api/auth/login')
          .set('Origin', origin)
          .set('Access-Control-Request-Method', 'POST');
        expect(preflight.headers['access-control-allow-origin']).toBeUndefined();
      }
    });

    it('allows local development origin only when configured in development and rejects untrusted origins', async () => {
      const devApp = createApp({
        rawEnv: {
          NODE_ENV: 'development',
          CLIENT_URL: 'http://localhost:5173/',
        },
      });

      const allowed = await request(devApp)
        .get('/api/health')
        .set('Origin', 'http://localhost:5173');
      expect(allowed.status).toBe(200);
      expect(allowed.headers['access-control-allow-origin']).toBe('http://localhost:5173');

      const rejected = await request(devApp)
        .get('/api/health')
        .set('Origin', 'https://untrusted.example');
      expect(rejected.headers['access-control-allow-origin']).toBeUndefined();
    });
  });

  describe('Express Trust Proxy & Rate Limiter IP Scoping for Render', () => {
    it('sets trust proxy to exactly 1 hop in production and false in development/test', () => {
      const prodApp = createApp({
        rawEnv: { NODE_ENV: 'production', CLIENT_URL: 'https://incidentdesk.vercel.app' },
      });
      const devApp = createApp({
        rawEnv: { NODE_ENV: 'development', CLIENT_URL: 'http://localhost:5173' },
      });
      const testApp = createApp({
        rawEnv: { NODE_ENV: 'test', CLIENT_URL: 'http://localhost:5173' },
      });

      expect(prodApp.get('trust proxy')).toBe(1);
      expect(prodApp.get('trust proxy')).not.toBe(true);
      expect(prodApp.get('trust proxy')).not.toBe('*');
      expect(devApp.get('trust proxy')).toBe(false);
      expect(testApp.get('trust proxy')).toBe(false);
    });

    it('identifies client IPs per Render proxy hop and ignores spoofed extra leftmost X-Forwarded-For values', async () => {
      const prodApp = createApp({
        rawEnv: { NODE_ENV: 'production', CLIENT_URL: 'https://incidentdesk.vercel.app' },
      });

      // With trust proxy = 1, the rightmost forwarded IP (203.0.113.10) is treated as the
      // client IP added by Render's reverse proxy, even if an attacker prepends forged IPs.
      for (let i = 0; i < 5; i += 1) {
        const res = await request(prodApp)
          .post('/api/auth/forgot-password')
          .set('X-Forwarded-For', `198.51.100.${i + 1}, 203.0.113.10`)
          .send({ email: 'invalid-email' });
        expect(res.status).toBe(400);
      }

      // 6th attempt from same real client IP (203.0.113.10) with a different forged leftmost IP is throttled
      const throttled = await request(prodApp)
        .post('/api/auth/forgot-password')
        .set('X-Forwarded-For', '198.51.100.99, 203.0.113.10')
        .send({ email: 'invalid-email' });
      expect(throttled.status).toBe(429);

      // A genuinely distinct client IP behind the proxy is not blocked by the first client's bucket
      const otherClient = await request(prodApp)
        .post('/api/auth/forgot-password')
        .set('X-Forwarded-For', '203.0.113.42')
        .send({ email: 'invalid-email' });
      expect(otherClient.status).toBe(400);
    });
  });

  describe('Independent Server Package & Render Configuration', () => {
    it('declares an independent server package without workspace hoisting or frontend dependencies', () => {
      const serverPkgPath = path.join(SERVER_ROOT, 'package.json');
      const serverPkg = JSON.parse(fs.readFileSync(serverPkgPath, 'utf8'));

      expect(serverPkg.name).toBe('incidentdesk-server');
      expect(serverPkg.scripts.start).toBe('node src/server.js');
      expect(serverPkg.dependencies.express).toBeDefined();
      expect(serverPkg.dependencies.mongoose).toBeDefined();
      expect(serverPkg.dependencies.react).toBeUndefined();
      expect(serverPkg.dependencies.vite).toBeUndefined();
      expect(serverPkg.dependencies.nodemailer).toBeUndefined();
      expect(serverPkg.devDependencies['eslint-plugin-react']).toBeUndefined();
    });
  });
});
