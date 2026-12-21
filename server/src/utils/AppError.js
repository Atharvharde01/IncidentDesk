export class AppError extends Error {
  constructor(message, statusCode = 500, details = undefined) {
    if (!Number.isInteger(statusCode) || statusCode < 400 || statusCode > 599) {
      throw new RangeError('AppError statusCode must be an integer between 400 and 599');
    }

    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.isOperational = statusCode < 500;

    if (details !== undefined) {
      this.details = details;
    }

    Error.captureStackTrace(this, this.constructor);
  }
}

export default AppError;
