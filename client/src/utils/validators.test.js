import { describe, it, expect } from 'vitest';
import vercelConfig from '../../vercel.json';
import { INITIAL_MOCK_INCIDENTS } from '../data/mockData';
import { resolveApiBaseUrl } from '../services/api';
import { computeDashboardSummary, getUserInitials } from './formatters';
import {
  getUtf8ByteLength,
  validateForgotPasswordForm,
  validateIncidentForm,
  validateLoginForm,
  validatePassword,
  validateRegisterForm,
  validateResetPasswordForm,
  validateResolutionNotes,
} from './validators';

describe('Frontend validators and formatters (M3/M4 backend alignment)', () => {
  it('measures UTF-8 byte lengths accurately for ASCII and multibyte passwords', () => {
    expect(getUtf8ByteLength('a'.repeat(72))).toBe(72);
    expect(validatePassword('a'.repeat(72))).toBeNull();
    expect(validatePassword('a'.repeat(73))).toMatch(/72 UTF-8 bytes/i);

    // 24 × 3-byte '₹' = 72 bytes (valid); 25 × 3-byte '₹' = 75 bytes (invalid)
    expect(validatePassword('₹'.repeat(24))).toBeNull();
    expect(validatePassword('₹'.repeat(25))).toMatch(/72 UTF-8 bytes/i);
  });

  it('validates login and register forms consistently', () => {
    expect(
      validateLoginForm({ email: 'dev@incidentdesk.dev', password: 'StrongPassword123' })
    ).toEqual({});
    expect(
      validateRegisterForm({
        name: 'Atharv Harde',
        email: 'dev@incidentdesk.dev',
        password: 'StrongPassword123',
        confirmPassword: 'StrongPassword123',
      })
    ).toEqual({});

    expect(validateForgotPasswordForm({ email: 'dev@incidentdesk.dev' })).toEqual({});
    expect(validateForgotPasswordForm({ email: 'bad' }).email).toBeTruthy();

    expect(
      validateResetPasswordForm({
        newPassword: 'NewStrongPassword123',
        confirmPassword: 'NewStrongPassword123',
      })
    ).toEqual({});
    expect(
      validateResetPasswordForm({
        newPassword: 'NewStrongPassword123',
        confirmPassword: 'OtherPassword123',
      }).confirmPassword
    ).toMatch(/do not match/i);
  });

  it('validates incident form payloads and resolution notes', () => {
    expect(
      validateIncidentForm({
        title: 'API 500 spike',
        description: 'Checkout calls failing with HTTP 500.',
        affectedService: 'Payment Service',
        environment: 'Production',
        severity: 'Critical',
      })
    ).toEqual({});

    const bad = validateIncidentForm({
      title: 'No',
      description: '',
      affectedService: 'A',
      environment: 'InvalidEnv',
      severity: 'Urgent',
    });
    expect(bad.title).toBeTruthy();
    expect(bad.description).toBeTruthy();
    expect(bad.affectedService).toBeTruthy();
    expect(bad.environment).toBeTruthy();
    expect(bad.severity).toBeTruthy();

    expect(validateResolutionNotes('   ')).toMatch(/required/i);
    expect(validateResolutionNotes('Fixed timeout threshold and verified.')).toBeNull();
  });

  it('computes M4-shaped dashboard summary counters and user initials', () => {
    const summary = computeDashboardSummary(INITIAL_MOCK_INCIDENTS);
    expect(summary).toEqual({
      totalIncidents: 12,
      openIncidents: 3,
      investigatingIncidents: 3,
      criticalIncidents: 2,
      resolvedIncidents: 2,
      closedIncidents: 4,
    });

    expect(getUserInitials('Atharv Harde')).toBe('AH');
    expect(getUserInitials('Elena')).toBe('EL');
    expect(getUserInitials('')).toBe('U');
  });

  it('normalizes VITE_API_URL without trailing slashes and falls back to local API URL', () => {
    expect(resolveApiBaseUrl('https://incidentdesk-api.onrender.com/api/')).toBe(
      'https://incidentdesk-api.onrender.com/api'
    );
    expect(resolveApiBaseUrl('  https://incidentdesk-api.onrender.com/api  ')).toBe(
      'https://incidentdesk-api.onrender.com/api'
    );
    expect(resolveApiBaseUrl('')).toBe('http://localhost:5000/api');
    expect(resolveApiBaseUrl(undefined)).toBe('http://localhost:5000/api');
  });

  it('configures client/vercel.json SPA fallback rewrites covering all direct React routes', () => {
    expect(vercelConfig.$schema).toBe('https://openapi.vercel.sh/vercel.json');
    expect(vercelConfig.rewrites).toEqual([
      {
        source: '/(.*)',
        destination: '/index.html',
      },
    ]);

    const rewriteRegex = new RegExp(`^${vercelConfig.rewrites[0].source}$`);
    const directSpaRoutes = [
      '/login',
      '/register',
      '/dashboard',
      '/incidents',
      '/incidents/new',
      '/incidents/6766ca20b3e2a10012346001',
      '/incidents/6766ca20b3e2a10012346001/edit',
      '/forgot-password',
      '/reset-password',
    ];
    for (const routePath of directSpaRoutes) {
      expect(rewriteRegex.test(routePath)).toBe(true);
    }
  });
});
