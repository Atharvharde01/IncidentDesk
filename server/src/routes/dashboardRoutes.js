import { Router } from 'express';
import { getDashboardSummaryController } from '../controllers/dashboardController.js';
import authenticate from '../middleware/authenticate.js';

const router = Router();

router.use(authenticate);

router.get('/summary', getDashboardSummaryController);

export default router;
