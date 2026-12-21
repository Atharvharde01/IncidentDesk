import mongoose from 'mongoose';
import env from './env.js';

export const DEFAULT_DB_NAME = 'incidentdesk_db';

const READY_STATE_LABELS = Object.freeze({
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting',
});

let listenersRegistered = false;
let inFlightConnection = null;

const sanitizeMessage = (message) => {
  if (typeof message !== 'string') {
    return 'Unknown database error';
  }
  return message.replace(/mongodb(\+srv)?:\/\/[^\s]+/gi, '[REDACTED_MONGODB_URI]');
};

const resolveDbNameOption = (uri) => {
  try {
    const parsed = new URL(uri);
    const pathDbName = parsed.pathname.replace(/^\/+|\/+$/g, '');
    return pathDbName ? {} : { dbName: DEFAULT_DB_NAME };
  } catch {
    return {};
  }
};

const registerConnectionListeners = () => {
  if (listenersRegistered) {
    return;
  }

  mongoose.connection.on('connected', () => {
    if (process.env.NODE_ENV !== 'test') {
      const dbName = mongoose.connection.name || DEFAULT_DB_NAME;
      console.log(`MongoDB connected (database: ${dbName})`);
    }
  });

  mongoose.connection.on('error', (error) => {
    if (process.env.NODE_ENV !== 'test') {
      console.error(`MongoDB connection error: ${sanitizeMessage(error?.message)}`);
    }
  });

  mongoose.connection.on('disconnected', () => {
    if (process.env.NODE_ENV !== 'test') {
      console.log('MongoDB disconnected');
    }
  });

  listenersRegistered = true;
};

export const connectDatabase = async (uri = env.mongodbUri) => {
  if (typeof uri !== 'string' || !uri.trim()) {
    throw new Error('MONGODB_URI is required to connect to MongoDB');
  }

  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }

  if (inFlightConnection) {
    return inFlightConnection;
  }

  registerConnectionListeners();

  const options = {
    serverSelectionTimeoutMS: 10000,
    ...resolveDbNameOption(uri.trim()),
  };

  inFlightConnection = mongoose
    .connect(uri.trim(), options)
    .then(() => mongoose.connection)
    .catch((error) => {
      const safeError = new Error(
        `Failed to connect to MongoDB: ${sanitizeMessage(error?.message)}`
      );
      safeError.cause = error;
      throw safeError;
    })
    .finally(() => {
      inFlightConnection = null;
    });

  return inFlightConnection;
};

export const disconnectDatabase = async () => {
  if (mongoose.connection.readyState === 0) {
    return;
  }

  await mongoose.disconnect();
};

export const getDatabaseReadiness = () => {
  const state = mongoose.connection.readyState;
  return {
    isReady: state === 1,
    status: READY_STATE_LABELS[state] || 'disconnected',
  };
};
