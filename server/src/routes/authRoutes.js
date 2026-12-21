import { Router } from 'express';
import { MemoryStore, rateLimit } from 'express-rate-limit';
import {
  forgotPassword,
  login,
  me,
  register,
  resetPassword,
  updateMe,
} from '../controllers/authController.js';
import authenticate from '../middleware/authenticate.js';
import validateRequest from '../middleware/validateRequest.js';
import {
  forgotPasswordValidators,
  loginValidators,
  registerValidators,
  resetPasswordValidators,
  updateProfileValidators,
} from '../validators/authValidators.js';

const ONE_HOUR_MS = 60 * 60 * 1000;
const FIFTEEN_MINUTES_MS = 15 * 60 * 1000;

const registerRateLimitStore = new MemoryStore();
const loginRateLimitStore = new MemoryStore();
const forgotPasswordRateLimitStore = new MemoryStore();
const resetPasswordRateLimitStore = new MemoryStore();

export const registerRateLimiter = rateLimit({
  windowMs: ONE_HOUR_MS,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  store: registerRateLimitStore,
  handler: (_req, res) => {
    res.status(429).json({
      success: false,
      message: 'Too many registration attempts. Please try again later.',
    });
  },
});

export const loginRateLimiter = rateLimit({
  windowMs: FIFTEEN_MINUTES_MS,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  store: loginRateLimitStore,
  handler: (_req, res) => {
    res.status(429).json({
      success: false,
      message: 'Too many login attempts. Please try again later.',
    });
  },
});

export const forgotPasswordRateLimiter = rateLimit({
  windowMs: FIFTEEN_MINUTES_MS,
  limit: 5,
  standardHeaders: true,
  legacyHeaders: false,
  store: forgotPasswordRateLimitStore,
  handler: (_req, res) => {
    res.status(429).json({
      success: false,
      message: 'Too many password reset requests. Please try again later.',
    });
  },
});

export const resetPasswordRateLimiter = rateLimit({
  windowMs: FIFTEEN_MINUTES_MS,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  store: resetPasswordRateLimitStore,
  handler: (_req, res) => {
    res.status(429).json({
      success: false,
      message: 'Too many password reset attempts. Please try again later.',
    });
  },
});

export const resetAuthRateLimiters = () => {
  registerRateLimitStore.resetAll();
  loginRateLimitStore.resetAll();
  forgotPasswordRateLimitStore.resetAll();
  resetPasswordRateLimitStore.resetAll();
};

const router = Router();

router.post('/register', registerRateLimiter, registerValidators, validateRequest, register);
router.post('/login', loginRateLimiter, loginValidators, validateRequest, login);
router.post(
  '/forgot-password',
  forgotPasswordRateLimiter,
  forgotPasswordValidators,
  validateRequest,
  forgotPassword
);
router.post(
  '/reset-password',
  resetPasswordRateLimiter,
  resetPasswordValidators,
  validateRequest,
  resetPassword
);
router.get('/me', authenticate, me);
router.patch('/me', authenticate, updateProfileValidators, validateRequest, updateMe);

export default router;
