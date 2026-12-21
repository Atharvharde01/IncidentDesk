import Incident from '../models/Incident.js';
import User from '../models/User.js';
import AppError from '../utils/AppError.js';

export const SAFE_USER_SELECT = 'name email';
export const DEFAULT_PAGE = 1;
export const DEFAULT_LIMIT = 10;
export const MAX_LIMIT = 100;

export const ALLOWED_STATUS_TRANSITIONS = Object.freeze({
  Open: Object.freeze(['Investigating']),
  Investigating: Object.freeze(['Resolved']),
  Resolved: Object.freeze(['Closed']),
  Closed: Object.freeze([]),
});

export const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const extractUserId = (ref) => {
  if (!ref) {
    return null;
  }
  if (typeof ref === 'object' && ref._id !== undefined) {
    return String(ref._id);
  }
  return String(ref);
};

const formatPopulatedUser = (userRef) => {
  if (!userRef) {
    return null;
  }
  if (typeof userRef === 'object' && userRef._id !== undefined) {
    return {
      id: String(userRef._id),
      name: userRef.name,
      email: userRef.email,
    };
  }
  return String(userRef);
};

export const formatIncident = (doc) => ({
  id: String(doc._id),
  title: doc.title,
  description: doc.description,
  affectedService: doc.affectedService,
  environment: doc.environment,
  severity: doc.severity,
  status: doc.status,
  assignedTo: formatPopulatedUser(doc.assignedTo),
  createdBy: formatPopulatedUser(doc.createdBy),
  resolutionNotes: doc.resolutionNotes ?? '',
  resolvedAt: doc.resolvedAt ?? null,
  closedAt: doc.closedAt ?? null,
  createdAt: doc.createdAt ?? null,
  updatedAt: doc.updatedAt ?? null,
});

const verifyAssigneeExists = async (assignedTo) => {
  if (assignedTo === undefined || assignedTo === null) {
    return null;
  }

  const exists = await User.exists({ _id: assignedTo });
  if (!exists) {
    throw new AppError('Assigned user does not exist', 400);
  }

  return assignedTo;
};

export const createIncident = async (payload, currentUser) => {
  if (!currentUser?.id) {
    throw new AppError('Authentication required', 401);
  }

  const verifiedAssignee = await verifyAssigneeExists(payload.assignedTo);

  const incident = await Incident.create({
    title: payload.title.trim(),
    description: payload.description.trim(),
    affectedService: payload.affectedService.trim(),
    environment: payload.environment ?? 'Production',
    severity: payload.severity ?? 'Medium',
    status: 'Open',
    assignedTo: verifiedAssignee,
    createdBy: currentUser.id,
    resolutionNotes: '',
    resolvedAt: null,
    closedAt: null,
  });

  await incident.populate([
    { path: 'createdBy', select: SAFE_USER_SELECT },
    { path: 'assignedTo', select: SAFE_USER_SELECT },
  ]);

  return formatIncident(incident);
};

export const listIncidents = async (queryParams = {}) => {
  const filter = {};

  if (queryParams.status) {
    filter.status = queryParams.status;
  }
  if (queryParams.severity) {
    filter.severity = queryParams.severity;
  }
  if (queryParams.environment) {
    filter.environment = queryParams.environment;
  }
  if (queryParams.assignedTo) {
    filter.assignedTo = queryParams.assignedTo;
  }
  if (queryParams.createdBy) {
    filter.createdBy = queryParams.createdBy;
  }

  if (typeof queryParams.search === 'string') {
    const trimmedSearch = queryParams.search.trim();
    if (trimmedSearch.length > 0) {
      const searchRegex = new RegExp(escapeRegex(trimmedSearch), 'i');
      filter.$or = [
        { title: searchRegex },
        { description: searchRegex },
        { affectedService: searchRegex },
      ];
    }
  }

  const page = Math.max(DEFAULT_PAGE, Number(queryParams.page) || DEFAULT_PAGE);
  const limit = Math.min(MAX_LIMIT, Math.max(1, Number(queryParams.limit) || DEFAULT_LIMIT));
  const skip = (page - 1) * limit;

  const sortDirection = queryParams.sort === 'asc' || queryParams.sort === 'createdAt' ? 1 : -1;
  const sortOption = { createdAt: sortDirection };

  const [incidents, total] = await Promise.all([
    Incident.find(filter)
      .sort(sortOption)
      .skip(skip)
      .limit(limit)
      .populate('createdBy', SAFE_USER_SELECT)
      .populate('assignedTo', SAFE_USER_SELECT)
      .lean(),
    Incident.countDocuments(filter),
  ]);

  const totalPages = total === 0 ? 0 : Math.ceil(total / limit);

  return {
    incidents: incidents.map(formatIncident),
    pagination: {
      page,
      limit,
      total,
      totalPages,
    },
  };
};

export const getIncidentById = async (incidentId) => {
  const incident = await Incident.findById(incidentId)
    .populate('createdBy', SAFE_USER_SELECT)
    .populate('assignedTo', SAFE_USER_SELECT)
    .lean();

  if (!incident) {
    throw new AppError('Incident not found', 404);
  }

  return formatIncident(incident);
};

export const updateIncidentDetails = async (incidentId, payload, currentUser) => {
  if (!currentUser?.id) {
    throw new AppError('Authentication required', 401);
  }

  const incident = await Incident.findById(incidentId);
  if (!incident) {
    throw new AppError('Incident not found', 404);
  }

  if (extractUserId(incident.createdBy) !== String(currentUser.id)) {
    throw new AppError('Only the incident creator can edit incident details', 403);
  }

  if (incident.status === 'Resolved' || incident.status === 'Closed') {
    throw new AppError('Resolved or closed incidents cannot be edited', 409);
  }

  if (Object.hasOwn(payload, 'title')) {
    incident.title = payload.title.trim();
  }
  if (Object.hasOwn(payload, 'description')) {
    incident.description = payload.description.trim();
  }
  if (Object.hasOwn(payload, 'affectedService')) {
    incident.affectedService = payload.affectedService.trim();
  }
  if (Object.hasOwn(payload, 'environment')) {
    incident.environment = payload.environment;
  }
  if (Object.hasOwn(payload, 'severity')) {
    incident.severity = payload.severity;
  }
  if (Object.hasOwn(payload, 'assignedTo')) {
    incident.assignedTo = await verifyAssigneeExists(payload.assignedTo);
  }

  await incident.save();
  await incident.populate([
    { path: 'createdBy', select: SAFE_USER_SELECT },
    { path: 'assignedTo', select: SAFE_USER_SELECT },
  ]);

  return formatIncident(incident);
};

export const updateIncidentStatus = async (incidentId, payload, currentUser) => {
  if (!currentUser?.id) {
    throw new AppError('Authentication required', 401);
  }

  const incident = await Incident.findById(incidentId);
  if (!incident) {
    throw new AppError('Incident not found', 404);
  }

  const currentUserId = String(currentUser.id);
  const isCreator = extractUserId(incident.createdBy) === currentUserId;
  const isAssignee =
    incident.assignedTo !== null && extractUserId(incident.assignedTo) === currentUserId;

  if (!isCreator && !isAssignee) {
    throw new AppError(
      'Only the incident creator or assigned developer can update incident status',
      403
    );
  }

  const nextStatus = payload.status;
  const allowedNext = ALLOWED_STATUS_TRANSITIONS[incident.status] || [];
  if (!allowedNext.includes(nextStatus)) {
    throw new AppError(`Invalid status transition from ${incident.status} to ${nextStatus}`, 400);
  }

  if (nextStatus === 'Resolved') {
    const notes = typeof payload.resolutionNotes === 'string' ? payload.resolutionNotes.trim() : '';
    if (!notes) {
      throw new AppError('Resolution notes are required when resolving an incident', 400);
    }

    incident.status = 'Resolved';
    incident.resolutionNotes = notes;
    incident.resolvedAt = new Date();
    incident.closedAt = null;
  } else if (nextStatus === 'Closed') {
    incident.status = 'Closed';
    incident.closedAt = new Date();
  } else if (nextStatus === 'Investigating') {
    incident.status = 'Investigating';
    incident.resolvedAt = null;
    incident.closedAt = null;
  }

  await incident.save();
  await incident.populate([
    { path: 'createdBy', select: SAFE_USER_SELECT },
    { path: 'assignedTo', select: SAFE_USER_SELECT },
  ]);

  return formatIncident(incident);
};

export const deleteIncident = async (incidentId, currentUser) => {
  if (!currentUser?.id) {
    throw new AppError('Authentication required', 401);
  }

  const incident = await Incident.findById(incidentId);
  if (!incident) {
    throw new AppError('Incident not found', 404);
  }

  if (extractUserId(incident.createdBy) !== String(currentUser.id)) {
    throw new AppError('Only the incident creator can delete an incident', 403);
  }

  if (incident.status !== 'Open') {
    throw new AppError('Only Open incidents can be deleted', 409);
  }

  await Incident.deleteOne({ _id: incident._id });

  return { id: String(incident._id) };
};
