import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import mongoose from 'mongoose';
import { connectDatabase, disconnectDatabase, DEFAULT_DB_NAME } from '../src/config/database.js';
import { startServer, shutdownServer } from '../src/server.js';

const setReadyState = (state) => {
  Object.defineProperty(mongoose.connection, 'readyState', {
    value: state,
    configurable: true,
    writable: true,
  });
};

const VALID_TEST_ENV = {
  PORT: '5000',
  NODE_ENV: 'test',
  CLIENT_URL: 'http://localhost:5173',
  MONGODB_URI: 'mongodb+srv://user:pass@cluster0.example.mongodb.net/incidentdesk_db',
  JWT_SECRET: '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',
  JWT_EXPIRES_IN: '1h',
};

describe('MongoDB Connection & Concurrency', () => {
  const originalReadyState = mongoose.connection.readyState;

  beforeEach(() => {
    vi.restoreAllMocks();
    setReadyState(0);
  });

  afterEach(() => {
    setReadyState(originalReadyState);
  });

  it('connects using MONGODB_URI and defaults dbName to incidentdesk_db when URI has no db path', async () => {
    const connectSpy = vi.spyOn(mongoose, 'connect').mockResolvedValue(mongoose);

    await connectDatabase('mongodb+srv://user:pass@cluster0.example.mongodb.net/');

    expect(connectSpy).toHaveBeenCalledTimes(1);
    expect(connectSpy).toHaveBeenCalledWith(
      'mongodb+srv://user:pass@cluster0.example.mongodb.net/',
      expect.objectContaining({
        dbName: DEFAULT_DB_NAME,
        serverSelectionTimeoutMS: 10000,
      })
    );
  });

  it('preserves explicit database name when present in MONGODB_URI', async () => {
    const connectSpy = vi.spyOn(mongoose, 'connect').mockResolvedValue(mongoose);

    await connectDatabase('mongodb+srv://user:pass@cluster0.example.mongodb.net/incidentdesk_db');

    expect(connectSpy).toHaveBeenCalledTimes(1);
    const [, options] = connectSpy.mock.calls[0];
    expect(options.dbName).toBeUndefined();
  });

  it('does not create duplicate connections when already connected', async () => {
    setReadyState(1);
    const connectSpy = vi.spyOn(mongoose, 'connect').mockResolvedValue(mongoose);

    const connection = await connectDatabase(VALID_TEST_ENV.MONGODB_URI);

    expect(connection).toBe(mongoose.connection);
    expect(connectSpy).not.toHaveBeenCalled();
  });

  it('shares a single connection attempt across concurrent connectDatabase calls', async () => {
    let resolveConnect;
    const connectSpy = vi.spyOn(mongoose, 'connect').mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveConnect = () => {
            setReadyState(1);
            resolve(mongoose);
          };
        })
    );

    const p1 = connectDatabase(VALID_TEST_ENV.MONGODB_URI);
    const p2 = connectDatabase(VALID_TEST_ENV.MONGODB_URI);
    const p3 = connectDatabase(VALID_TEST_ENV.MONGODB_URI);

    expect(connectSpy).toHaveBeenCalledTimes(1);

    resolveConnect();
    const [conn1, conn2, conn3] = await Promise.all([p1, p2, p3]);

    expect(conn1).toBe(mongoose.connection);
    expect(conn2).toBe(conn1);
    expect(conn3).toBe(conn1);
    expect(connectSpy).toHaveBeenCalledTimes(1);
  });

  it('clears the in-flight connection promise on failure and allows subsequent retries', async () => {
    let rejectFirst;
    const connectSpy = vi
      .spyOn(mongoose, 'connect')
      .mockImplementationOnce(
        () =>
          new Promise((_resolve, reject) => {
            rejectFirst = () => reject(new Error('Transient network failure'));
          })
      )
      .mockImplementationOnce(async () => {
        setReadyState(1);
        return mongoose;
      });

    const p1 = connectDatabase(VALID_TEST_ENV.MONGODB_URI);
    const p2 = connectDatabase(VALID_TEST_ENV.MONGODB_URI);

    expect(connectSpy).toHaveBeenCalledTimes(1);
    rejectFirst();

    const results = await Promise.allSettled([p1, p2]);
    expect(results[0].status).toBe('rejected');
    expect(results[1].status).toBe('rejected');
    expect(results[0].reason.message).toContain('Transient network failure');

    const retryConnection = await connectDatabase(VALID_TEST_ENV.MONGODB_URI);
    expect(retryConnection).toBe(mongoose.connection);
    expect(connectSpy).toHaveBeenCalledTimes(2);
  });

  it('sanitizes connection failure errors so credentials are never exposed', async () => {
    vi.spyOn(mongoose, 'connect').mockRejectedValue(
      new Error('Failed for mongodb+srv://admin:topsecret@cluster0.mongodb.net/incidentdesk_db')
    );

    await expect(
      connectDatabase('mongodb+srv://admin:topsecret@cluster0.mongodb.net/incidentdesk_db')
    ).rejects.toThrow(/\[REDACTED_MONGODB_URI\]/);
  });

  it('disconnects cleanly when connected and no-ops when already disconnected', async () => {
    const disconnectSpy = vi.spyOn(mongoose, 'disconnect').mockResolvedValue();

    setReadyState(0);
    await disconnectDatabase();
    expect(disconnectSpy).not.toHaveBeenCalled();

    setReadyState(1);
    await disconnectDatabase();
    expect(disconnectSpy).toHaveBeenCalledTimes(1);
  });
});

describe('Server Startup & Graceful Shutdown Lifecycle', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('does not start the HTTP server when MongoDB connection fails', async () => {
    const listenSpy = vi.fn();
    const fakeApp = { listen: listenSpy };
    const failingConnect = vi.fn().mockRejectedValue(new Error('MongoDB unreachable'));

    await expect(
      startServer({
        appInstance: fakeApp,
        rawEnv: VALID_TEST_ENV,
        connectDb: failingConnect,
        registerSignals: false,
      })
    ).rejects.toThrow('MongoDB unreachable');

    expect(failingConnect).toHaveBeenCalledTimes(1);
    expect(listenSpy).not.toHaveBeenCalled();
  });

  it('cleans up the MongoDB connection if the HTTP listener fails after database connection', async () => {
    const connectDb = vi.fn().mockResolvedValue();
    const disconnectDb = vi.fn().mockResolvedValue();

    const fakeApp = {
      listen: vi.fn(() => ({
        once: vi.fn((event, handler) => {
          if (event === 'error') {
            queueMicrotask(() => handler(new Error('EADDRINUSE: port 5000 in use')));
          }
        }),
      })),
    };

    await expect(
      startServer({
        appInstance: fakeApp,
        rawEnv: VALID_TEST_ENV,
        connectDb,
        disconnectDb,
        registerSignals: false,
      })
    ).rejects.toThrow(/EADDRINUSE/);

    expect(connectDb).toHaveBeenCalledTimes(1);
    expect(disconnectDb).toHaveBeenCalledTimes(1);
  });

  it('completes normal shutdown by closing HTTP traffic before disconnecting MongoDB', async () => {
    const callOrder = [];

    const fakeHttpServer = {
      once: vi.fn(),
      close: vi.fn((cb) => {
        callOrder.push('http.close');
        cb();
      }),
    };

    const fakeApp = {
      listen: vi.fn((_port, _host, cb) => {
        callOrder.push('http.listen');
        cb();
        return fakeHttpServer;
      }),
    };

    const connectDb = vi.fn(async () => {
      callOrder.push('db.connect');
    });

    const disconnectDb = vi.fn(async () => {
      callOrder.push('db.disconnect');
    });

    const { server } = await startServer({
      appInstance: fakeApp,
      rawEnv: VALID_TEST_ENV,
      connectDb,
      disconnectDb,
      registerSignals: false,
    });

    expect(fakeApp.listen).toHaveBeenCalledWith(5000, '0.0.0.0', expect.any(Function));

    const onExit = vi.fn();
    await shutdownServer(server, { disconnectDb, signal: 'SIGTERM', onExit });

    expect(callOrder).toEqual(['db.connect', 'http.listen', 'http.close', 'db.disconnect']);
    expect(onExit).toHaveBeenCalledWith(0);
  });

  it('still disconnects MongoDB when closing the HTTP server fails', async () => {
    const disconnectDb = vi.fn().mockResolvedValue();
    const fakeServer = {
      close: vi.fn((cb) => cb(new Error('HTTP close failed'))),
    };
    const onExit = vi.fn();

    await shutdownServer(fakeServer, { disconnectDb, signal: 'SIGTERM', onExit });

    expect(fakeServer.close).toHaveBeenCalledTimes(1);
    expect(disconnectDb).toHaveBeenCalledTimes(1);
    expect(onExit).toHaveBeenCalledWith(1);
  });

  it('reports non-zero exit when MongoDB disconnection fails during shutdown', async () => {
    const disconnectDb = vi.fn().mockRejectedValue(new Error('Disconnect failed'));
    const fakeServer = {
      close: vi.fn((cb) => cb()),
    };
    const onExit = vi.fn();

    await shutdownServer(fakeServer, { disconnectDb, signal: 'SIGINT', onExit });

    expect(fakeServer.close).toHaveBeenCalledTimes(1);
    expect(disconnectDb).toHaveBeenCalledTimes(1);
    expect(onExit).toHaveBeenCalledWith(1);
  });

  it('prevents duplicate shutdown execution across multiple shutdown signals', async () => {
    let closeCallback;
    const fakeHttpServer = {
      once: vi.fn(),
      close: vi.fn((cb) => {
        closeCallback = cb;
      }),
    };
    const fakeApp = {
      listen: vi.fn((_port, _host, cb) => {
        cb();
        return fakeHttpServer;
      }),
    };
    const connectDb = vi.fn().mockResolvedValue();
    const disconnectDb = vi.fn().mockResolvedValue();
    const onExit = vi.fn();

    const { shutdown, cleanupSignals } = await startServer({
      appInstance: fakeApp,
      rawEnv: VALID_TEST_ENV,
      connectDb,
      disconnectDb,
      registerSignals: true,
      onExit,
    });

    try {
      const first = shutdown('SIGINT');
      const second = shutdown('SIGTERM');

      expect(second).toBe(first);
      expect(fakeHttpServer.close).toHaveBeenCalledTimes(1);

      closeCallback();
      await first;

      expect(disconnectDb).toHaveBeenCalledTimes(1);
      expect(onExit).toHaveBeenCalledTimes(1);
      expect(onExit).toHaveBeenCalledWith(0);
    } finally {
      cleanupSignals();
    }
  });

  it('enforces a bounded shutdown timeout when HTTP server close hangs', async () => {
    const hangingServer = {
      close: vi.fn(() => {
        // Intentionally never calls callback
      }),
    };
    const disconnectDb = vi.fn().mockResolvedValue();
    const onExit = vi.fn();

    await shutdownServer(hangingServer, {
      disconnectDb,
      signal: 'SIGTERM',
      timeoutMs: 25,
      onExit,
    });

    expect(hangingServer.close).toHaveBeenCalledTimes(1);
    expect(onExit).toHaveBeenCalledWith(1);
  });
});
