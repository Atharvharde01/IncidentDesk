import { body } from 'express-validator';

export const MIN_PASSWORD_LENGTH = 8;
export const MAX_BCRYPT_PASSWORD_BYTES = 72;

const createEmailValidator = () =>
  body('email')
    .exists({ values: 'falsy' })
    .withMessage('Email is required')
    .bail()
    .isString()
    .withMessage('Email must be a string')
    .bail()
    .trim()
    .isEmail()
    .withMessage('Please provide a valid email address')
    .bail()
    .toLowerCase();

const createPasswordValidator = (fieldName = 'password') =>
  body(fieldName)
    .exists({ values: 'falsy' })
    .withMessage('Password is required')
    .bail()
    .isString()
    .withMessage('Password must be a string')
    .bail()
    .isLength({ min: MIN_PASSWORD_LENGTH })
    .withMessage(`Password must be at least ${MIN_PASSWORD_LENGTH} characters long`)
    .bail()
    .custom((value) => Buffer.byteLength(value, 'utf8') <= MAX_BCRYPT_PASSWORD_BYTES)
    .withMessage(`Password cannot exceed ${MAX_BCRYPT_PASSWORD_BYTES} bytes`);

export const registerValidators = [
  body('name')
    .exists({ values: 'falsy' })
    .withMessage('Name is required')
    .bail()
    .isString()
    .withMessage('Name must be a string')
    .bail()
    .trim()
    .isLength({ min: 2, max: 80 })
    .withMessage('Name must be between 2 and 80 characters'),
  createEmailValidator(),
  createPasswordValidator('password'),
];

export const loginValidators = [createEmailValidator(), createPasswordValidator('password')];

export const forgotPasswordValidators = [createEmailValidator()];

export const resetPasswordValidators = [
  body('token')
    .exists({ values: 'falsy' })
    .withMessage('Password reset token is required')
    .bail()
    .isString()
    .withMessage('Password reset token must be a string')
    .bail()
    .trim()
    .notEmpty()
    .withMessage('Password reset token is required'),
  createPasswordValidator('newPassword'),
];

const PROFILE_ALLOWED_FIELDS = new Set(['name']);

const validateProfileAllowedFields = (req, res, next) => {
  if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
    return res.status(400).json({
      success: false,
      message: 'Validation failed',
      errors: [{ field: 'body', message: 'Request body must be a JSON object' }],
    });
  }

  const keys = Object.keys(req.body);
  const disallowedKeys = keys.filter(
    (key) => !PROFILE_ALLOWED_FIELDS.has(key) || key.startsWith('$') || key.startsWith('__')
  );

  if (disallowedKeys.length > 0) {
    return res.status(400).json({
      success: false,
      message: 'Validation failed',
      errors: disallowedKeys.map((field) => ({
        field,
        message: `Field '${field}' cannot be modified through profile update`,
      })),
    });
  }

  return next();
};

export const updateProfileValidators = [
  validateProfileAllowedFields,
  body('name')
    .exists({ values: 'falsy' })
    .withMessage('Name is required')
    .bail()
    .isString()
    .withMessage('Name must be a string')
    .bail()
    .trim()
    .isLength({ min: 2, max: 80 })
    .withMessage('Name must be between 2 and 80 characters'),
];
