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

const MONGO_PROTOCOLS = ['mongodb:', 'mongodb+srv:'];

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

  if (errors.length > 0) {
    throw new Error(`Environment configuration validation failed:\n- ${errors.join('\n- ')}`);
  }

  return {
    port,
    nodeEnv,
    clientUrl,
    mongodbUri,
  };
};

const env = {
  port: Number(process.env.PORT) || 5000,
  nodeEnv: process.env.NODE_ENV || 'development',
  clientUrl: process.env.CLIENT_URL || 'http://localhost:5173',
  mongodbUri: process.env.MONGODB_URI || '',
};

export default env;
