import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import env from '../config/env.js';
import User from '../models/User.js';
import AppError from '../utils/AppError.js';
import generateToken from '../utils/generateToken.js';
import { sendPasswordResetEmail } from './mailService.js';

export const BCRYPT_SALT_ROUNDS = 12;
export const RESET_TOKEN_BYTES = 32;
export const RESET_TOKEN_TTL_MINUTES = 15;
export const RESET_TOKEN_TTL_MS = RESET_TOKEN_TTL_MINUTES * 60 * 1000;
export const FORGOT_PASSWORD_MIN_RESPONSE_MS = 300;
export const FORGOT_PASSWORD_JITTER_MAX_MS = 35;
export const FORGOT_PASSWORD_GENERIC_MESSAGE =
  'If an account exists for this email address, password reset instructions will be sent.';

const sleepMs = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const equalizeForgotPasswordTiming = async (startedAtMs, minResponseMs) => {
  if (!Number.isFinite(minResponseMs) || minResponseMs <= 0) {
    return;
  }
  const jitterMs = crypto.randomInt(0, FORGOT_PASSWORD_JITTER_MAX_MS + 1);
  const targetMs = minResponseMs + jitterMs;
  const remainingMs = targetMs - (Date.now() - startedAtMs);
  if (remainingMs > 0) {
    await sleepMs(remainingMs);
  }
};

const INVALID_CREDENTIALS_MESSAGE = 'Invalid email or password';
const EMAIL_ALREADY_EXISTS_MESSAGE = 'An account with this email already exists';
const INVALID_RESET_TOKEN_MESSAGE = 'This password reset link is invalid or has already been used.';
const EXPIRED_RESET_TOKEN_MESSAGE =
  'This password reset link has expired. Please request a new password reset link.';
const RESET_TOKEN_HEX_REGEX = /^[0-9a-f]{64}$/i;
const DUMMY_PASSWORD_HASH = '$2b$12$igc7bZuHOsB.W1kypSBZO.KisFtnj9sJrRfZqdyRZ1xsFQBXoPymK';

export const hashResetToken = (rawToken) =>
  crypto.createHash('sha256').update(String(rawToken)).digest('hex');

export const formatUser = (user) => ({
  id: String(user._id),
  name: user.name,
  email: user.email,
});

const getConfiguredClientBaseUrl = () => {
  const configured =
    typeof process.env.CLIENT_URL === 'string' && process.env.CLIENT_URL.trim() !== ''
      ? process.env.CLIENT_URL.trim()
      : env.clientUrl;
  return configured.replace(/\/+$/, '');
};

export const registerUser = async ({ name, email, password }) => {
  const normalizedName = name.trim();
  const normalizedEmail = email.trim().toLowerCase();

  const existingUser = await User.findOne({ email: normalizedEmail });
  if (existingUser) {
    throw new AppError(EMAIL_ALREADY_EXISTS_MESSAGE, 409);
  }

  const passwordHash = await bcrypt.hash(password, BCRYPT_SALT_ROUNDS);

  let user;
  try {
    user = await User.create({
      name: normalizedName,
      email: normalizedEmail,
      passwordHash,
    });
  } catch (error) {
    if (error?.code === 11000) {
      throw new AppError(EMAIL_ALREADY_EXISTS_MESSAGE, 409);
    }
    throw error;
  }

  const tokenVersion = Number.isInteger(user.tokenVersion) ? user.tokenVersion : 0;
  const tokenData = generateToken(user._id, tokenVersion);

  return {
    user: formatUser(user),
    ...tokenData,
  };
};

export const loginUser = async ({ email, password }) => {
  const normalizedEmail = email.trim().toLowerCase();

  const user = await User.findOne({ email: normalizedEmail }).select('+passwordHash');

  if (!user || !user.passwordHash) {
    await bcrypt.compare(password, DUMMY_PASSWORD_HASH);
    throw new AppError(INVALID_CREDENTIALS_MESSAGE, 401);
  }

  const isPasswordValid = await bcrypt.compare(password, user.passwordHash);
  if (!isPasswordValid) {
    throw new AppError(INVALID_CREDENTIALS_MESSAGE, 401);
  }

  const tokenVersion = Number.isInteger(user.tokenVersion) ? user.tokenVersion : 0;
  const tokenData = generateToken(user._id, tokenVersion);

  return {
    user: formatUser(user),
    ...tokenData,
  };
};

export const getUserById = async (userId) => {
  const user = await User.findById(userId);
  return user ? formatUser(user) : null;
};

export const getAuthenticatedUserById = async (userId) => {
  const user = await User.findById(userId);
  if (!user) {
    return null;
  }

  return {
    user: formatUser(user),
    tokenVersion: Number.isInteger(user.tokenVersion) ? user.tokenVersion : 0,
  };
};

export const updateCurrentUserProfile = async (userId, { name }) => {
  const normalizedName = name.trim();
  const updatedUser = await User.findByIdAndUpdate(
    userId,
    { $set: { name: normalizedName } },
    { returnDocument: 'after', runValidators: true }
  );

  if (!updatedUser) {
    throw new AppError('User account not found', 404);
  }

  return {
    user: formatUser(updatedUser),
  };
};

export const requestPasswordReset = async (
  { email },
  { minResponseMs = process.env.NODE_ENV === 'test' ? 0 : FORGOT_PASSWORD_MIN_RESPONSE_MS } = {}
) => {
  const startedAtMs = Date.now();
  const normalizedEmail = email.trim().toLowerCase();
  const user = await User.findOne({ email: normalizedEmail });

  const rawToken = crypto.randomBytes(RESET_TOKEN_BYTES).toString('hex');
  const tokenHash = hashResetToken(rawToken);

  if (!user) {
    await equalizeForgotPasswordTiming(startedAtMs, minResponseMs);
    return {
      message: FORGOT_PASSWORD_GENERIC_MESSAGE,
    };
  }

  const expiresAt = new Date(Date.now() + RESET_TOKEN_TTL_MS);

  await User.updateOne(
    { _id: user._id },
    {
      $set: {
        passwordResetTokenHash: tokenHash,
        passwordResetExpiresAt: expiresAt,
      },
    }
  );

  const resetUrl = `${getConfiguredClientBaseUrl()}/reset-password?token=${encodeURIComponent(rawToken)}`;

  try {
    await sendPasswordResetEmail({
      to: user.email,
      name: user.name,
      resetUrl,
      expiresInMinutes: RESET_TOKEN_TTL_MINUTES,
    });
  } catch (error) {
    try {
      await User.updateOne(
        { _id: user._id, passwordResetTokenHash: tokenHash },
        {
          $set: {
            passwordResetTokenHash: null,
            passwordResetExpiresAt: null,
          },
        }
      );
    } catch {
      // Suppress rollback noise to preserve non-enumerating public response
    }

    if (process.env.NODE_ENV !== 'test') {
      const safeErrorLabel = error?.code || error?.name || 'MAIL_DELIVERY_ERROR';
      console.error(`[Mail] Password reset email delivery failed (${safeErrorLabel})`);
    }
  }

  await equalizeForgotPasswordTiming(startedAtMs, minResponseMs);

  return {
    message: FORGOT_PASSWORD_GENERIC_MESSAGE,
  };
};

export const resetPassword = async ({ token, newPassword }) => {
  const normalizedToken = typeof token === 'string' ? token.trim() : '';
  if (!RESET_TOKEN_HEX_REGEX.test(normalizedToken)) {
    throw new AppError(INVALID_RESET_TOKEN_MESSAGE, 400);
  }

  const tokenHash = hashResetToken(normalizedToken);
  const passwordHash = await bcrypt.hash(newPassword, BCRYPT_SALT_ROUNDS);
  const now = new Date();

  // Single atomic conditional update: consumes valid unexpired token once, updates password,
  // clears reset token fields, and increments tokenVersion to invalidate all prior JWTs.
  const updatedUser = await User.findOneAndUpdate(
    {
      passwordResetTokenHash: tokenHash,
      passwordResetExpiresAt: { $gt: now },
    },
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
  );

  if (updatedUser) {
    return {
      message: 'Password updated successfully. Please sign in with your new password.',
    };
  }

  // Atomically clean up an expired token if one matched so we can return a clear expired message
  const expiredMatch = await User.findOneAndUpdate(
    {
      passwordResetTokenHash: tokenHash,
      passwordResetExpiresAt: { $lte: now },
    },
    {
      $set: {
        passwordResetTokenHash: null,
        passwordResetExpiresAt: null,
      },
    }
  );

  if (expiredMatch) {
    throw new AppError(EXPIRED_RESET_TOKEN_MESSAGE, 400);
  }

  throw new AppError(INVALID_RESET_TOKEN_MESSAGE, 400);
};
