import { Router } from 'express';
import { getHealth, getHealthReady } from '../controllers/healthController.js';

const router = Router();

router.get('/', getHealth);
router.get('/ready', getHealthReady);

export default router;
