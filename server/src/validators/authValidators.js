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

const createPasswordValidator = () =>
  body('password')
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
  createPasswordValidator(),
];

export const loginValidators = [createEmailValidator(), createPasswordValidator()];
