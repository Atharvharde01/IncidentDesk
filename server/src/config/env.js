import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({
  path: path.resolve(__dirname, '../../.env'),
  quiet: process.env.NODE_ENV === 'test',
});

export const VALID_NODE_ENVS = Object.freeze(['development', 'test', 'production']);
export const MIN_JWT_SECRET_LENGTH = 32;
export const DEFAULT_JWT_EXPIRES_IN = '1h';
export const MAX_JWT_EXPIRES_IN_SECONDS = 86400;

const MONGO_PROTOCOLS = ['mongodb:', 'mongodb+srv:'];
const DURATION_REGEX = /^(\d+)([smhd]?)$/;
const SIMPLE_EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DISPLAY_EMAIL_REGEX = /^.+<\s*[^\s@]+@[^\s@]+\.[^\s@]+\s*>$/;
const PLACEHOLDER_REGEX = /<[^>]+>/;
const UNIT_SECONDS = Object.freeze({
  '': 1,
  s: 1,
  m: 60,
  h: 3600,
  d: 86400,
});

const isValidMailFrom = (value) =>
  SIMPLE_EMAIL_REGEX.test(value) || DISPLAY_EMAIL_REGEX.test(value);

export const getSmtpConfig = (rawEnv = process.env) => {
  const host = typeof rawEnv.SMTP_HOST === 'string' ? rawEnv.SMTP_HOST.trim() : '';
  const rawPort = rawEnv.SMTP_PORT !== undefined ? String(rawEnv.SMTP_PORT).trim() : '';
  const rawSecure =
    typeof rawEnv.SMTP_SECURE === 'string' ? rawEnv.SMTP_SECURE.trim().toLowerCase() : '';
  const user = typeof rawEnv.SMTP_USER === 'string' ? rawEnv.SMTP_USER.trim() : '';
  const pass = typeof rawEnv.SMTP_PASS === 'string' ? rawEnv.SMTP_PASS : '';
  const from = typeof rawEnv.MAIL_FROM === 'string' ? rawEnv.MAIL_FROM.trim() : '';

  const anyConfigured = Boolean(host || user || pass.trim() || from);

  const port = rawPort ? Number(rawPort) : 587;
  const secure = rawSecure === '' ? port === 465 : rawSecure === 'true';

  return {
    configured: Boolean(host && from),
    anyConfigured,
    host,
    port,
    rawPort,
    secure,
    rawSecure,
    user,
    pass,
    from,
  };
};

export const parseJwtExpirySeconds = (rawValue) => {
  if (typeof rawValue !== 'string' && typeof rawValue !== 'number') {
    return null;
  }

  const normalized = String(rawValue).trim();
  const match = DURATION_REGEX.exec(normalized);
  if (!match) {
    return null;
  }

  const amount = Number(match[1]);
  const unit = match[2];
  if (!Number.isSafeInteger(amount) || amount <= 0) {
    return null;
  }

  const seconds = amount * UNIT_SECONDS[unit];
  if (!Number.isSafeInteger(seconds) || seconds < 1 || seconds > MAX_JWT_EXPIRES_IN_SECONDS) {
    return null;
  }

  return seconds;
};

export const validateEnv = (rawEnv = process.env) => {
  const errors = [];

  const rawPort = rawEnv.PORT;
  const port = Number(rawPort);
  if (
    rawPort === undefined ||
    String(rawPort).trim() === '' ||
    !Number.isInteger(port) ||
    port < 1 ||
    port > 65535
  ) {
    errors.push('PORT must be a valid integer between 1 and 65535');
  }

  const nodeEnv = typeof rawEnv.NODE_ENV === 'string' ? rawEnv.NODE_ENV.trim() : '';
  if (!VALID_NODE_ENVS.includes(nodeEnv)) {
    errors.push(`NODE_ENV must be one of: ${VALID_NODE_ENVS.join(', ')}`);
  }

  const clientUrl = typeof rawEnv.CLIENT_URL === 'string' ? rawEnv.CLIENT_URL.trim() : '';
  if (!clientUrl) {
    errors.push('CLIENT_URL is required');
  } else {
    try {
      const parsedClientUrl = new URL(clientUrl);
      if (!['http:', 'https:'].includes(parsedClientUrl.protocol)) {
        errors.push('CLIENT_URL must use http:// or https://');
      }
    } catch {
      errors.push('CLIENT_URL must be a valid URL');
    }
  }

  const mongodbUri = typeof rawEnv.MONGODB_URI === 'string' ? rawEnv.MONGODB_URI.trim() : '';
  if (!mongodbUri) {
    errors.push('MONGODB_URI is required');
  } else if (/<[^>]+>/.test(mongodbUri)) {
    errors.push('MONGODB_URI contains unreplaced placeholder values');
  } else {
    try {
      const parsedMongoUrl = new URL(mongodbUri);
      if (!MONGO_PROTOCOLS.includes(parsedMongoUrl.protocol)) {
        errors.push('MONGODB_URI must use the mongodb:// or mongodb+srv:// protocol');
      }
    } catch {
      errors.push('MONGODB_URI must be a valid MongoDB connection string');
    }
  }

  const jwtSecret = typeof rawEnv.JWT_SECRET === 'string' ? rawEnv.JWT_SECRET.trim() : '';
  if (!jwtSecret) {
    errors.push('JWT_SECRET is required');
  } else if (/<[^>]+>/.test(jwtSecret)) {
    errors.push('JWT_SECRET contains unreplaced placeholder values');
  } else if (jwtSecret.length < MIN_JWT_SECRET_LENGTH) {
    errors.push(`JWT_SECRET must be at least ${MIN_JWT_SECRET_LENGTH} characters long`);
  }

  const rawJwtExpiresIn =
    rawEnv.JWT_EXPIRES_IN === undefined || String(rawEnv.JWT_EXPIRES_IN).trim() === ''
      ? DEFAULT_JWT_EXPIRES_IN
      : String(rawEnv.JWT_EXPIRES_IN).trim();
  const jwtExpiresInSeconds = parseJwtExpirySeconds(rawJwtExpiresIn);
  if (jwtExpiresInSeconds === null) {
    errors.push(
      `JWT_EXPIRES_IN must be a valid positive duration up to ${MAX_JWT_EXPIRES_IN_SECONDS}s (e.g. 15m, 1h, 3600)`
    );
  }

  const smtp = getSmtpConfig(rawEnv);
  if (smtp.anyConfigured) {
    if (!smtp.host) {
      errors.push('SMTP_HOST is required when SMTP email configuration is provided');
    } else if (PLACEHOLDER_REGEX.test(smtp.host)) {
      errors.push('SMTP_HOST contains unreplaced placeholder values');
    }

    if (
      smtp.rawPort !== '' &&
      (!Number.isInteger(smtp.port) || smtp.port < 1 || smtp.port > 65535)
    ) {
      errors.push('SMTP_PORT must be a valid integer between 1 and 65535');
    }

    if (smtp.rawSecure !== '' && smtp.rawSecure !== 'true' && smtp.rawSecure !== 'false') {
      errors.push('SMTP_SECURE must be either true or false');
    }

    const hasUser = Boolean(smtp.user);
    const hasPass = Boolean(smtp.pass.trim());
    if (hasUser !== hasPass) {
      errors.push('SMTP_USER and SMTP_PASS must both be provided together');
    } else {
      if (hasUser && PLACEHOLDER_REGEX.test(smtp.user)) {
        errors.push('SMTP_USER contains unreplaced placeholder values');
      }
      if (hasPass && PLACEHOLDER_REGEX.test(smtp.pass)) {
        errors.push('SMTP_PASS contains unreplaced placeholder values');
      }
    }

    if (!smtp.from) {
      errors.push('MAIL_FROM is required when SMTP email configuration is provided');
    } else if (!isValidMailFrom(smtp.from)) {
      errors.push('MAIL_FROM must be a valid email address');
    }
  }

  if (errors.length > 0) {
    throw new Error(`Environment configuration validation failed:\n- ${errors.join('\n- ')}`);
  }

  return {
    port,
    nodeEnv,
    clientUrl,
    mongodbUri,
    jwtSecret,
    jwtExpiresIn: rawJwtExpiresIn,
    jwtExpiresInSeconds,
  };
};

const env = {
  port: Number(process.env.PORT) || 5000,
  nodeEnv: process.env.NODE_ENV || 'development',
  clientUrl: process.env.CLIENT_URL || 'http://localhost:5173',
  mongodbUri: process.env.MONGODB_URI || '',
  jwtSecret: process.env.JWT_SECRET || '',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || DEFAULT_JWT_EXPIRES_IN,
};

export default env;
