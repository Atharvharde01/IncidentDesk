import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { MIN_JWT_SECRET_LENGTH } from '../config/env.js';
import { getAuthenticatedUserById } from '../services/authService.js';
import AppError from '../utils/AppError.js';
import { JWT_ALGORITHM, JWT_AUDIENCE, JWT_ISSUER } from '../utils/generateToken.js';

const BEARER_HEADER_REGEX = /^Bearer\s+(\S+)$/;
const OBJECT_ID_HEX_REGEX = /^[0-9a-fA-F]{24}$/;
const AUTH_REQUIRED_MESSAGE = 'Authentication required';
const INVALID_TOKEN_MESSAGE = 'Invalid or expired authentication token';

export const authenticate = async (req, _res, next) => {
  try {
    const authHeader = req.headers.authorization;
    if (typeof authHeader !== 'string') {
      return next(new AppError(AUTH_REQUIRED_MESSAGE, 401));
    }

    const match = BEARER_HEADER_REGEX.exec(authHeader.trim());
    if (!match) {
      return next(new AppError(AUTH_REQUIRED_MESSAGE, 401));
    }

    const token = match[1];
    const secret = typeof process.env.JWT_SECRET === 'string' ? process.env.JWT_SECRET.trim() : '';
    if (!secret || secret.length < MIN_JWT_SECRET_LENGTH) {
      return next(new AppError('JWT configuration is invalid', 500));
    }

    let payload;
    try {
      payload = jwt.verify(token, secret, {
        algorithms: [JWT_ALGORITHM],
        issuer: JWT_ISSUER,
        audience: JWT_AUDIENCE,
      });
    } catch {
      return next(new AppError(INVALID_TOKEN_MESSAGE, 401));
    }

    const subject = typeof payload?.sub === 'string' ? payload.sub : '';
    if (!OBJECT_ID_HEX_REGEX.test(subject) || !mongoose.Types.ObjectId.isValid(subject)) {
      return next(new AppError(INVALID_TOKEN_MESSAGE, 401));
    }

    const rawTokenVersion = payload?.tokenVersion;
    let jwtTokenVersion = 0;
    if (rawTokenVersion !== undefined) {
      if (!Number.isSafeInteger(rawTokenVersion) || rawTokenVersion < 0) {
        return next(new AppError(INVALID_TOKEN_MESSAGE, 401));
      }
      jwtTokenVersion = rawTokenVersion;
    }

    const authState = await getAuthenticatedUserById(subject);
    if (!authState) {
      return next(new AppError(INVALID_TOKEN_MESSAGE, 401));
    }

    if (jwtTokenVersion !== authState.tokenVersion) {
      return next(new AppError(INVALID_TOKEN_MESSAGE, 401));
    }

    req.user = authState.user;
    return next();
  } catch (error) {
    return next(error);
  }
};

export default authenticate;
