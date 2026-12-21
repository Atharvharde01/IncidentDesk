import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateEnv } from './config/env.js';
import { connectDatabase, disconnectDatabase } from './config/database.js';
import app from './app.js';

export const DEFAULT_SHUTDOWN_TIMEOUT_MS = 10000;
export const DEFAULT_HOST = '0.0.0.0';

const sanitizeErrorMessage = (message) => {
  if (typeof message !== 'string') {
    return 'Unknown error';
  }
  return message.replace(/mongodb(\+srv)?:\/\/[^\s]+/gi, '[REDACTED_MONGODB_URI]');
};

const closeHttpServer = (server) => {
  if (!server || typeof server.close !== 'function') {
    return Promise.resolve();
  }

  return new Promise((resolve, reject) => {
    try {
      server.close((error) => {
        if (error) {
          reject(error);
          return;
        }
        resolve();
      });
    } catch (error) {
      reject(error);
    }
  });
};

export const shutdownServer = async (
  server,
  {
    disconnectDb = disconnectDatabase,
    signal = 'SIGTERM',
    timeoutMs = DEFAULT_SHUTDOWN_TIMEOUT_MS,
    onExit = null,
  } = {}
) => {
  if (process.env.NODE_ENV !== 'test') {
    console.log(`Received ${signal}. Starting graceful shutdown...`);
  }

  let timeoutId = null;

  const performShutdown = async () => {
    let closeError = null;
    let dbError = null;

    try {
      await closeHttpServer(server);
    } catch (error) {
      closeError = error;
      if (process.env.NODE_ENV !== 'test') {
        console.error(`Error closing HTTP server: ${sanitizeErrorMessage(error?.message)}`);
      }
    } finally {
      try {
        await disconnectDb();
      } catch (error) {
        dbError = error;
        if (process.env.NODE_ENV !== 'test') {
          console.error(`Error disconnecting MongoDB: ${sanitizeErrorMessage(error?.message)}`);
        }
      }
    }

    const failure = closeError || dbError;
    if (failure) {
      throw failure;
    }
  };

  const timeoutPromise = new Promise((_resolve, reject) => {
    timeoutId = setTimeout(() => {
      reject(new Error(`Graceful shutdown timed out after ${timeoutMs}ms`));
    }, timeoutMs);

    if (typeof timeoutId.unref === 'function') {
      timeoutId.unref();
    }
  });

  try {
    await Promise.race([performShutdown(), timeoutPromise]);

    if (process.env.NODE_ENV !== 'test') {
      console.log('Graceful shutdown completed');
    }

    if (typeof onExit === 'function') {
      onExit(0);
    }
  } catch (error) {
    if (process.env.NODE_ENV !== 'test') {
      console.error(`Error during graceful shutdown: ${sanitizeErrorMessage(error?.message)}`);
    }

    if (typeof onExit === 'function') {
      onExit(1);
    } else {
      throw error;
    }
  } finally {
    if (timeoutId !== null) {
      clearTimeout(timeoutId);
    }
  }
};

export const startServer = async ({
  appInstance = app,
  rawEnv = process.env,
  host = rawEnv.HOST || DEFAULT_HOST,
  connectDb = connectDatabase,
  disconnectDb = disconnectDatabase,
  shutdownTimeoutMs = DEFAULT_SHUTDOWN_TIMEOUT_MS,
  registerSignals = true,
  onExit = (code) => process.exit(code),
} = {}) => {
  const config = validateEnv(rawEnv);

  await connectDb(config.mongodbUri);

  let server;
  try {
    server = await new Promise((resolve, reject) => {
      try {
        const httpServer = appInstance.listen(config.port, host, () => {
          queueMicrotask(() => resolve(httpServer));
        });
        httpServer.once('error', reject);
      } catch (error) {
        reject(error);
      }
    });
  } catch (listenError) {
    try {
      await disconnectDb();
    } catch (disconnectError) {
      if (config.nodeEnv !== 'test') {
        console.error(
          `Failed to clean up MongoDB connection after startup error: ${sanitizeErrorMessage(disconnectError?.message)}`
        );
      }
    }
    throw listenError;
  }

  if (config.nodeEnv !== 'test') {
    console.log(
      `IncidentDesk API server running in ${config.nodeEnv} mode on ${host}:${config.port}`
    );
  }

  let shutdownPromise = null;
  const triggerShutdown = (signal) => {
    if (shutdownPromise) {
      return shutdownPromise;
    }
    shutdownPromise = shutdownServer(server, {
      disconnectDb,
      signal,
      timeoutMs: shutdownTimeoutMs,
      onExit,
    });
    return shutdownPromise;
  };

  let cleanupSignals = () => {};
  if (registerSignals) {
    const onSigint = () => triggerShutdown('SIGINT');
    const onSigterm = () => triggerShutdown('SIGTERM');

    process.once('SIGINT', onSigint);
    process.once('SIGTERM', onSigterm);

    cleanupSignals = () => {
      process.removeListener('SIGINT', onSigint);
      process.removeListener('SIGTERM', onSigterm);
    };
  }

  return { server, config, shutdown: triggerShutdown, cleanupSignals };
};

const isMainModule =
  Boolean(process.argv[1]) && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMainModule) {
  startServer().catch((error) => {
    console.error(
      `Failed to start IncidentDesk API server: ${sanitizeErrorMessage(error?.message)}`
    );
    process.exit(1);
  });
}
