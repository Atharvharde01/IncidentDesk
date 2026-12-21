import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { validateEnv } from '../src/config/env.js';
import { connectDatabase, disconnectDatabase } from '../src/config/database.js';
import Incident from '../src/models/Incident.js';
import User from '../src/models/User.js';
import { BCRYPT_SALT_ROUNDS } from '../src/services/authService.js';
import {
  DEFAULT_CREDENTIALS_PATH,
  DEMO_DEVELOPER_PROFILES,
  generateSecurePassword,
  parseCredentialsFile,
  TARGET_DATABASE_NAME,
  validateDeveloperRoster,
} from './seedDemoWorkspace.js';

const __filename = fileURLToPath(import.meta.url);

export const validateRotationGuard = ({
  allowRotation,
  databaseName,
  nodeEnv = process.env.NODE_ENV,
}) => {
  if (
    String(nodeEnv || '')
      .trim()
      .toLowerCase() === 'production'
  ) {
    throw new Error(
      'Demo password rotation aborted: rotation is strictly disabled when NODE_ENV=production.'
    );
  }

  if (String(allowRotation).trim().toLowerCase() !== 'true') {
    throw new Error(
      'Demo password rotation aborted: explicit ALLOW_DEMO_PASSWORD_ROTATION=true environment flag is required.'
    );
  }

  if (databaseName !== TARGET_DATABASE_NAME) {
    throw new Error(
      `Demo password rotation aborted: target database must be "${TARGET_DATABASE_NAME}", found "${databaseName || 'unknown'}".`
    );
  }
};

export const formatCredentialsFile = (entries) =>
  [
    '# IncidentDesk Local Demo Developer Credentials (PRIVATE - GITIGNORED)',
    '# Format: Name | Email | Password',
    ...entries.map((entry) => `${entry.name} | ${entry.email} | ${entry.password}`),
    '',
  ].join('\n');

export const rotateDemoPasswords = async ({
  allowRotation = process.env.ALLOW_DEMO_PASSWORD_ROTATION,
  nodeEnv = process.env.NODE_ENV,
  credentialsPath = DEFAULT_CREDENTIALS_PATH,
} = {}) => {
  validateRotationGuard({ allowRotation, databaseName: TARGET_DATABASE_NAME, nodeEnv });
  validateEnv();

  await connectDatabase();

  try {
    const databaseName = mongoose.connection.db.databaseName;
    validateRotationGuard({ allowRotation, databaseName, nodeEnv });

    const targetEmails = DEMO_DEVELOPER_PROFILES.map((profile) => profile.email.toLowerCase());

    // Snapshot original non-demo accounts to verify they remain completely untouched
    const originalUsersBefore = await User.find({ email: { $nin: targetEmails } })
      .select('name email tokenVersion updatedAt')
      .sort({ email: 1 })
      .lean();
    const incidentCountBefore = await Incident.countDocuments();

    // Generate 8 unique, cryptographically secure passwords (< 72 UTF-8 bytes)
    const generatedPasswords = new Set();
    const rotatedEntries = [];

    for (const profile of DEMO_DEVELOPER_PROFILES) {
      let candidate;
      do {
        candidate = generateSecurePassword();
      } while (generatedPasswords.has(candidate));
      generatedPasswords.add(candidate);

      if (candidate.length < 16 || Buffer.byteLength(candidate, 'utf8') > 72) {
        throw new Error('Generated password failed security policy bounds');
      }

      rotatedEntries.push({
        name: profile.name,
        email: profile.email.toLowerCase(),
        password: candidate,
      });
    }

    validateDeveloperRoster(rotatedEntries);

    let rotatedCount = 0;
    const rotatedAccountReports = [];

    for (const entry of rotatedEntries) {
      const existing = await User.findOne({ email: entry.email }).select('name email tokenVersion');
      if (!existing) {
        throw new Error(`Intended demo developer account not found in database: ${entry.email}`);
      }
      if (existing.name !== entry.name) {
        throw new Error(
          `Demo account name mismatch for ${entry.email}: expected "${entry.name}", found "${existing.name}"`
        );
      }

      const previousTokenVersion = Number.isInteger(existing.tokenVersion)
        ? existing.tokenVersion
        : 0;
      const passwordHash = await bcrypt.hash(entry.password, BCRYPT_SALT_ROUNDS);

      const updated = await User.findOneAndUpdate(
        { _id: existing._id, email: entry.email },
        {
          $set: {
            passwordHash,
            passwordResetTokenHash: null,
            passwordResetExpiresAt: null,
          },
          $inc: {
            tokenVersion: 1,
          },
        },
        { returnDocument: 'after' }
      ).select('+passwordHash');

      if (!updated) {
        throw new Error(`Failed to rotate credentials for ${entry.email}`);
      }

      const verifiedNewHash =
        typeof updated.passwordHash === 'string' &&
        /^\$2[ab]\$12\$/.test(updated.passwordHash) &&
        (await bcrypt.compare(entry.password, updated.passwordHash));

      if (!verifiedNewHash) {
        throw new Error(`Post-rotation hash verification failed for ${entry.email}`);
      }

      rotatedCount += 1;
      rotatedAccountReports.push({
        name: updated.name,
        email: updated.email,
        previousTokenVersion,
        newTokenVersion: updated.tokenVersion,
        bcryptVerified: true,
      });
    }

    // Write rotated credentials privately (never print plaintext passwords)
    const fileContent = formatCredentialsFile(rotatedEntries);
    validateDeveloperRoster(parseCredentialsFile(fileContent));
    fs.writeFileSync(credentialsPath, fileContent, { encoding: 'utf8', mode: 0o600 });

    // Confirm non-demo original accounts and incident counts are completely untouched
    const originalUsersAfter = await User.find({ email: { $nin: targetEmails } })
      .select('name email tokenVersion updatedAt')
      .sort({ email: 1 })
      .lean();
    const incidentCountAfter = await Incident.countDocuments();

    if (
      originalUsersBefore.length !== originalUsersAfter.length ||
      JSON.stringify(originalUsersBefore) !== JSON.stringify(originalUsersAfter)
    ) {
      throw new Error('Post-rotation integrity error: non-demo user accounts changed unexpectedly');
    }

    if (incidentCountBefore !== incidentCountAfter) {
      throw new Error(
        'Post-rotation integrity error: incident document count changed unexpectedly'
      );
    }

    return {
      databaseName,
      rotatedCount,
      originalUsersPreserved: originalUsersAfter.map((u) => ({ name: u.name, email: u.email })),
      incidentCount: incidentCountAfter,
      credentialsFileUpdated: path.basename(credentialsPath),
      accounts: rotatedAccountReports,
    };
  } finally {
    await disconnectDatabase();
  }
};

const isDirectExecution =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);

if (isDirectExecution) {
  rotateDemoPasswords()
    .then((summary) => {
      console.log('IncidentDesk demo password rotation completed safely (passwords withheld):');
      console.log(JSON.stringify(summary, null, 2));
      process.exit(0);
    })
    .catch((error) => {
      console.error(`Demo password rotation failed: ${error.message}`);
      process.exit(1);
    });
}
