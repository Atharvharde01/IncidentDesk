import { describe, it, expect } from 'vitest';
import mongoose from 'mongoose';
import User from '../src/models/User.js';
import Incident, {
  INCIDENT_ENVIRONMENTS,
  INCIDENT_SEVERITIES,
  INCIDENT_STATUSES,
} from '../src/models/Incident.js';

const getValidationError = async (doc) => {
  try {
    await doc.validate();
    return undefined;
  } catch (error) {
    return error;
  }
};

describe('User Model Schema', () => {
  it('validates a valid user document and normalizes name and email', async () => {
    const user = new User({
      name: '  Atharv Harde  ',
      email: '  ATHARV@Example.COM  ',
      passwordHash: '$2a$10$hashedpasswordplaceholdervalue',
    });

    const error = await getValidationError(user);

    expect(error).toBeUndefined();
    expect(user.name).toBe('Atharv Harde');
    expect(user.email).toBe('atharv@example.com');
    expect(User.collection.collectionName).toBe('users');
  });

  it('requires name, email, and passwordHash and enforces constraints', async () => {
    const emptyError = await getValidationError(new User({}));

    expect(emptyError.errors.name).toBeDefined();
    expect(emptyError.errors.email).toBeDefined();
    expect(emptyError.errors.passwordHash).toBeDefined();

    const invalidError = await getValidationError(
      new User({
        name: 'A'.repeat(81),
        email: 'not-an-email',
        passwordHash: 'hash',
      })
    );

    expect(invalidError.errors.name).toBeDefined();
    expect(invalidError.errors.email).toBeDefined();
  });

  it('excludes passwordHash and password reset fields from default queries and JSON serialization', () => {
    const passwordPath = User.schema.path('passwordHash');
    const resetHashPath = User.schema.path('passwordResetTokenHash');
    const resetExpiryPath = User.schema.path('passwordResetExpiresAt');
    expect(passwordPath.options.select).toBe(false);
    expect(resetHashPath.options.select).toBe(false);
    expect(resetExpiryPath.options.select).toBe(false);

    const user = new User({
      name: 'Atharv',
      email: 'atharv@example.com',
      passwordHash: 'secret-bcrypt-hash',
      passwordResetTokenHash: 'secret-reset-hash',
      passwordResetExpiresAt: new Date(),
    });
    expect(user.tokenVersion).toBe(0);

    const serialized = user.toJSON();

    expect(serialized.passwordHash).toBeUndefined();
    expect(serialized.passwordResetTokenHash).toBeUndefined();
    expect(serialized.passwordResetExpiresAt).toBeUndefined();
    expect(serialized.email).toBe('atharv@example.com');
  });

  it('defines a unique index on email, sparse index on passwordResetTokenHash, and enables timestamps', () => {
    const indexes = User.schema.indexes();
    const emailIndex = indexes.find(([fields]) => fields.email === 1);
    const resetIndex = indexes.find(([fields]) => fields.passwordResetTokenHash === 1);

    expect(emailIndex).toBeDefined();
    expect(emailIndex[1].unique).toBe(true);
    expect(resetIndex).toBeDefined();
    expect(resetIndex[1].sparse).toBe(true);
    expect(User.schema.options.timestamps).toBe(true);
  });
});

describe('Incident Model Schema', () => {
  const creatorId = new mongoose.Types.ObjectId();
  const assigneeId = new mongoose.Types.ObjectId();

  const buildValidIncident = (overrides = {}) =>
    new Incident({
      title: 'Payment API returning HTTP 500 errors',
      description: 'Checkout requests are failing intermittently in production.',
      affectedService: 'Payment Service',
      createdBy: creatorId,
      ...overrides,
    });

  it('validates a valid incident and applies default field values', async () => {
    const incident = buildValidIncident();
    const error = await getValidationError(incident);

    expect(error).toBeUndefined();
    expect(Incident.collection.collectionName).toBe('incidents');
    expect(incident.environment).toBe('Production');
    expect(incident.severity).toBe('Medium');
    expect(incident.status).toBe('Open');
    expect(incident.assignedTo).toBeNull();
    expect(incident.resolutionNotes).toBe('');
    expect(incident.resolvedAt).toBeNull();
    expect(incident.closedAt).toBeNull();
    expect(Incident.schema.options.timestamps).toBe(true);
  });

  it('allows an optional assignedTo reference and requires createdBy', async () => {
    const withAssignee = buildValidIncident({ assignedTo: assigneeId });
    expect(await getValidationError(withAssignee)).toBeUndefined();
    expect(withAssignee.assignedTo.equals(assigneeId)).toBe(true);

    const error = await getValidationError(
      new Incident({
        title: 'Database latency spike',
        description: 'Read replica queries exceeding 3 seconds.',
        affectedService: 'Database Service',
      })
    );

    expect(error).toBeDefined();
    expect(error.errors.createdBy).toBeDefined();
  });

  it('enforces required text fields and max lengths', async () => {
    const emptyError = await getValidationError(new Incident({}));

    expect(emptyError.errors.title).toBeDefined();
    expect(emptyError.errors.description).toBeDefined();
    expect(emptyError.errors.affectedService).toBeDefined();
    expect(emptyError.errors.createdBy).toBeDefined();

    const longError = await getValidationError(
      buildValidIncident({
        title: 'T'.repeat(121),
        affectedService: 'S'.repeat(101),
      })
    );

    expect(longError.errors.title).toBeDefined();
    expect(longError.errors.affectedService).toBeDefined();
  });

  it('validates severity enum values', async () => {
    for (const severity of INCIDENT_SEVERITIES) {
      expect(await getValidationError(buildValidIncident({ severity }))).toBeUndefined();
    }

    const error = await getValidationError(buildValidIncident({ severity: 'Urgent' }));
    expect(error.errors.severity).toBeDefined();
  });

  it('validates status enum values', async () => {
    for (const status of INCIDENT_STATUSES) {
      expect(await getValidationError(buildValidIncident({ status }))).toBeUndefined();
    }

    const error = await getValidationError(buildValidIncident({ status: 'Pending' }));
    expect(error.errors.status).toBeDefined();
  });

  it('validates environment enum values', async () => {
    for (const environment of INCIDENT_ENVIRONMENTS) {
      expect(await getValidationError(buildValidIncident({ environment }))).toBeUndefined();
    }

    const error = await getValidationError(buildValidIncident({ environment: 'QA' }));
    expect(error.errors.environment).toBeDefined();
  });

  it('defines non-redundant indexes covering all queryable fields', () => {
    const indexKeys = Incident.schema.indexes().map(([fields]) => fields);

    expect(indexKeys).toContainEqual({ status: 1, severity: 1, createdAt: -1 });
    expect(indexKeys).toContainEqual({ severity: 1, createdAt: -1 });
    expect(indexKeys).toContainEqual({ environment: 1, status: 1 });
    expect(indexKeys).toContainEqual({ assignedTo: 1, status: 1 });
    expect(indexKeys).toContainEqual({ createdBy: 1, createdAt: -1 });
    expect(indexKeys).toContainEqual({ createdAt: -1 });
    expect(indexKeys).toHaveLength(6);
  });
});
