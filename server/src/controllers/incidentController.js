import {
  createIncident,
  deleteIncident,
  getIncidentById,
  listIncidents,
  updateIncidentDetails,
  updateIncidentStatus,
} from '../services/incidentService.js';

export const createIncidentController = async (req, res, next) => {
  try {
    const incident = await createIncident(req.body, req.user);

    return res.status(201).json({
      success: true,
      message: 'Incident created successfully',
      data: {
        incident,
      },
    });
  } catch (error) {
    return next(error);
  }
};

export const listIncidentsController = async (req, res, next) => {
  try {
    const data = await listIncidents(req.query);

    return res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
    return next(error);
  }
};

export const getIncidentByIdController = async (req, res, next) => {
  try {
    const incident = await getIncidentById(req.params.id);

    return res.status(200).json({
      success: true,
      data: {
        incident,
      },
    });
  } catch (error) {
    return next(error);
  }
};

export const updateIncidentController = async (req, res, next) => {
  try {
    const incident = await updateIncidentDetails(req.params.id, req.body, req.user);

    return res.status(200).json({
      success: true,
      message: 'Incident updated successfully',
      data: {
        incident,
      },
    });
  } catch (error) {
    return next(error);
  }
};

export const updateIncidentStatusController = async (req, res, next) => {
  try {
    const incident = await updateIncidentStatus(req.params.id, req.body, req.user);

    return res.status(200).json({
      success: true,
      message: 'Incident status updated successfully',
      data: {
        incident,
      },
    });
  } catch (error) {
    return next(error);
  }
};

export const deleteIncidentController = async (req, res, next) => {
  try {
    const result = await deleteIncident(req.params.id, req.user);

    return res.status(200).json({
      success: true,
      message: 'Incident deleted successfully',
      data: result,
    });
  } catch (error) {
    return next(error);
  }
};
