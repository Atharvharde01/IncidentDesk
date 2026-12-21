import { Router } from 'express';
import { getAssigneesController } from '../controllers/userController.js';
import authenticate from '../middleware/authenticate.js';

const router = Router();

router.use(authenticate);

router.get('/assignees', getAssigneesController);

export default router;
