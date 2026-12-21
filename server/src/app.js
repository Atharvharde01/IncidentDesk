import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import env, { normalizeOrigin, resolveTrustProxyHops } from './config/env.js';
import apiRoutes from './routes/index.js';
import { notFoundHandler } from './middleware/notFoundHandler.js';
import { errorHandler } from './middleware/errorHandler.js';

export const createCorsOptions = (rawEnv = process.env) => {
  const configuredOrigin =
    rawEnv.CLIENT_URL !== undefined ? normalizeOrigin(rawEnv.CLIENT_URL) : env.clientUrl;

  return {
    origin: (requestOrigin, callback) => {
      // Allow non-browser / server-to-server requests (e.g. Render health checks)
      if (!requestOrigin) {
        callback(null, true);
        return;
      }

      const normalizedRequestOrigin = normalizeOrigin(requestOrigin);
      if (configuredOrigin && normalizedRequestOrigin === configuredOrigin) {
        callback(null, true);
        return;
      }

      callback(null, false);
    },
    credentials: true,
  };
};

export const createApp = ({ rawEnv = process.env } = {}) => {
  const app = express();
  const nodeEnv =
    typeof rawEnv.NODE_ENV === 'string' && rawEnv.NODE_ENV.trim()
      ? rawEnv.NODE_ENV.trim()
      : env.nodeEnv;
  const trustProxyHops = resolveTrustProxyHops(rawEnv) ?? 0;

  // Narrowly scope proxy trust (1 hop behind Render's TLS reverse proxy in production;
  // never trust arbitrary forwarded headers via `true` or `'*'`).
  app.set('trust proxy', trustProxyHops > 0 ? trustProxyHops : false);

  app.use(helmet());
  app.use(cors(createCorsOptions(rawEnv)));

  if (nodeEnv !== 'test') {
    app.use(morgan(nodeEnv === 'production' ? 'combined' : 'dev'));
  }

  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));

  app.use('/api', apiRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
};

const app = createApp();

export default app;
