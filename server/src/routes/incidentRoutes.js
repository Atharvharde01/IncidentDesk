import { Router } from 'express';
import {
  createIncidentController,
  deleteIncidentController,
  getIncidentByIdController,
  listIncidentsController,
  updateIncidentController,
  updateIncidentStatusController,
} from '../controllers/incidentController.js';
import authenticate from '../middleware/authenticate.js';
import validateRequest from '../middleware/validateRequest.js';
import {
  createIncidentValidators,
  incidentIdParamValidator,
  listIncidentsValidators,
  updateIncidentStatusValidators,
  updateIncidentValidators,
} from '../validators/incidentValidators.js';

const router = Router();

router.use(authenticate);

router.post('/', createIncidentValidators, validateRequest, createIncidentController);
router.get('/', listIncidentsValidators, validateRequest, listIncidentsController);
router.get('/:id', incidentIdParamValidator, validateRequest, getIncidentByIdController);
router.patch(
  '/:id',
  incidentIdParamValidator,
  updateIncidentValidators,
  validateRequest,
  updateIncidentController
);
router.patch(
  '/:id/status',
  incidentIdParamValidator,
  updateIncidentStatusValidators,
  validateRequest,
  updateIncidentStatusController
);
router.delete('/:id', incidentIdParamValidator, validateRequest, deleteIncidentController);

export default router;
