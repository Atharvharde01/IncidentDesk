import { Router } from 'express';
import { MemoryStore, rateLimit } from 'express-rate-limit';
import { login, me, register } from '../controllers/authController.js';
import authenticate from '../middleware/authenticate.js';
import validateRequest from '../middleware/validateRequest.js';
import { loginValidators, registerValidators } from '../validators/authValidators.js';

const ONE_HOUR_MS = 60 * 60 * 1000;
const FIFTEEN_MINUTES_MS = 15 * 60 * 1000;

const registerRateLimitStore = new MemoryStore();
const loginRateLimitStore = new MemoryStore();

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

export const resetAuthRateLimiters = () => {
  registerRateLimitStore.resetAll();
  loginRateLimitStore.resetAll();
};

const router = Router();

router.post('/register', registerRateLimiter, registerValidators, validateRequest, register);
router.post('/login', loginRateLimiter, loginValidators, validateRequest, login);
router.get('/me', authenticate, me);

export default router;
