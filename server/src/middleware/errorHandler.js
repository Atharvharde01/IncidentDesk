import env from '../config/env.js';

const MONGO_CONNECTION_ERROR_NAMES = new Set([
  'MongooseServerSelectionError',
  'MongoServerSelectionError',
  'MongoNetworkError',
  'MongoNetworkTimeoutError',
  'MongoTimeoutError',
  'MongooseError',
]);

const normalizeStatusCode = (value) => {
  if (Number.isInteger(value) && value >= 400 && value <= 599) {
    return value;
  }
  return 500;
};

export const errorHandler = (err, _req, res, _next) => {
  const nodeEnv = process.env.NODE_ENV || env.nodeEnv;
  const isProduction = nodeEnv === 'production';
  const isDevelopment = nodeEnv === 'development';

  let statusCode = normalizeStatusCode(err.statusCode ?? err.status);
  let message = err.message || 'Internal Server Error';
  let errors;

  if (err.name === 'ValidationError' && err.errors) {
    statusCode = 400;
    message = 'Validation failed';
    errors = Object.values(err.errors).map((item) => ({
      field: item.path,
      message: item.message,
    }));
  } else if (err.code === 11000) {
    statusCode = 409;
    const fields = Object.keys(err.keyPattern || err.keyValue || {});
    message =
      fields.length > 0 ? `Duplicate value for field: ${fields.join(', ')}` : 'Duplicate key error';
  } else if (err.name === 'CastError') {
    statusCode = 400;
    message = err.path ? `Invalid ${err.path} format` : 'Invalid identifier format';
  } else if (
    MONGO_CONNECTION_ERROR_NAMES.has(err.name) ||
    (typeof err.name === 'string' && err.name.startsWith('Mongo'))
  ) {
    statusCode = 503;
    message = 'Database service unavailable';
  } else if (err instanceof SyntaxError && err.type === 'entity.parse.failed') {
    statusCode = 400;
    message = 'Invalid JSON payload';
  } else if (statusCode >= 500) {
    if (isProduction) {
      message = 'Internal Server Error';
    } else if (err.details !== undefined) {
      errors = err.details;
    }
  } else if (err.isOperational) {
    if (!isProduction && err.details !== undefined) {
      errors = err.details;
    }
  } else if (isProduction) {
    message = 'Bad Request';
  } else if (err.details !== undefined) {
    errors = err.details;
  }

  const response = {
    success: false,
    message,
  };

  if (errors !== undefined) {
    response.errors = errors;
  }

  if (isDevelopment && err.stack) {
    response.stack = err.stack;
  }

  res.status(statusCode).json(response);
};
