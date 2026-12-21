import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import {
  DEFAULT_JWT_EXPIRES_IN,
  MIN_JWT_SECRET_LENGTH,
  parseJwtExpirySeconds,
} from '../config/env.js';
import AppError from './AppError.js';

export const JWT_ALGORITHM = 'HS256';
export const JWT_ISSUER = 'incidentdesk-api';
export const JWT_AUDIENCE = 'incidentdesk-client';

const OBJECT_ID_HEX_REGEX = /^[0-9a-fA-F]{24}$/;

export const generateToken = (userId, tokenVersion = 0) => {
  const subject = userId !== undefined && userId !== null ? String(userId) : '';
  if (!OBJECT_ID_HEX_REGEX.test(subject) || !mongoose.Types.ObjectId.isValid(subject)) {
    throw new AppError('Invalid user identifier for token generation', 500);
  }

  const normalizedTokenVersion =
    tokenVersion === undefined || tokenVersion === null ? 0 : Number(tokenVersion);
  if (!Number.isSafeInteger(normalizedTokenVersion) || normalizedTokenVersion < 0) {
    throw new AppError('Invalid token version for token generation', 500);
  }

  const secret = typeof process.env.JWT_SECRET === 'string' ? process.env.JWT_SECRET.trim() : '';
  if (!secret || secret.length < MIN_JWT_SECRET_LENGTH) {
    throw new AppError('JWT configuration is invalid', 500);
  }

  const rawExpiry =
    process.env.JWT_EXPIRES_IN && process.env.JWT_EXPIRES_IN.trim() !== ''
      ? process.env.JWT_EXPIRES_IN.trim()
      : DEFAULT_JWT_EXPIRES_IN;
  const expiresIn = parseJwtExpirySeconds(rawExpiry);
  if (expiresIn === null) {
    throw new AppError('JWT expiry configuration is invalid', 500);
  }

  const accessToken = jwt.sign({ tokenVersion: normalizedTokenVersion }, secret, {
    algorithm: JWT_ALGORITHM,
    expiresIn,
    subject,
    issuer: JWT_ISSUER,
    audience: JWT_AUDIENCE,
  });

  return {
    accessToken,
    tokenType: 'Bearer',
    expiresIn,
  };
};

export default generateToken;
