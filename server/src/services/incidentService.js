import Incident from '../models/Incident.js';
import User from '../models/User.js';
import AppError from '../utils/AppError.js';

export const SAFE_USER_SELECT = 'name email';
export const DEFAULT_PAGE = 1;
export const DEFAULT_LIMIT = 10;
export const MAX_LIMIT = 100;

export const EDITABLE_STATUSES = Object.freeze(['Open', 'Investigating']);

export const ALLOWED_STATUS_TRANSITIONS = Object.freeze({
  Open: Object.freeze(['Investigating']),
  Investigating: Object.freeze(['Resolved']),
  Resolved: Object.freeze(['Closed']),
  Closed: Object.freeze([]),
});

const REQUIRED_PREVIOUS_STATUS = Object.freeze({
  Investigating: 'Open',
  Resolved: 'Investigating',
  Closed: 'Resolved',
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

const findIncidentStateForError = async (incidentId, fields) =>
  Incident.findById(incidentId).select(fields).lean();

const isAuthorizedStatusActor = (incident, userId) => {
  const isCreator = extractUserId(incident.createdBy) === userId;
  const isAssignee = incident.assignedTo !== null && extractUserId(incident.assignedTo) === userId;
  return isCreator || isAssignee;
};

export const computeStrictClosedAt = (resolvedAt, nowMs = Date.now()) => {
  const resolvedAtMs = resolvedAt ? new Date(resolvedAt).getTime() : 0;
  if (resolvedAtMs && !Number.isNaN(resolvedAtMs) && nowMs <= resolvedAtMs) {
    return new Date(resolvedAtMs + 1);
  }
  return new Date(nowMs);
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
  if (queryParams.assignedTo === 'unassigned') {
    filter.assignedTo = null;
  } else if (queryParams.assignedTo) {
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

  const currentUserId = String(currentUser.id);
  const updateFields = {};

  if (Object.hasOwn(payload, 'title')) {
    updateFields.title = payload.title.trim();
  }
  if (Object.hasOwn(payload, 'description')) {
    updateFields.description = payload.description.trim();
  }
  if (Object.hasOwn(payload, 'affectedService')) {
    updateFields.affectedService = payload.affectedService.trim();
  }
  if (Object.hasOwn(payload, 'environment')) {
    updateFields.environment = payload.environment;
  }
  if (Object.hasOwn(payload, 'severity')) {
    updateFields.severity = payload.severity;
  }
  if (Object.hasOwn(payload, 'assignedTo')) {
    updateFields.assignedTo = await verifyAssigneeExists(payload.assignedTo);
  }

  // Atomic conditional update: creator ownership AND editable status verified in one DB write.
  const updated = await Incident.findOneAndUpdate(
    {
      _id: incidentId,
      createdBy: currentUserId,
      status: { $in: EDITABLE_STATUSES },
    },
    { $set: updateFields },
    { returnDocument: 'after', runValidators: true }
  )
    .populate('createdBy', SAFE_USER_SELECT)
    .populate('assignedTo', SAFE_USER_SELECT)
    .lean();

  if (updated) {
    return formatIncident(updated);
  }

  const existing = await findIncidentStateForError(incidentId, 'createdBy status');
  if (!existing) {
    throw new AppError('Incident not found', 404);
  }
  if (extractUserId(existing.createdBy) !== currentUserId) {
    throw new AppError('Only the incident creator can edit incident details', 403);
  }
  if (!EDITABLE_STATUSES.includes(existing.status)) {
    throw new AppError('Resolved or closed incidents cannot be edited', 409);
  }

  throw new AppError('Incident was modified concurrently; please retry', 409);
};

export const updateIncidentStatus = async (incidentId, payload, currentUser) => {
  if (!currentUser?.id) {
    throw new AppError('Authentication required', 401);
  }

  const currentUserId = String(currentUser.id);
  const nextStatus = payload.status;
  const expectedCurrentStatus = REQUIRED_PREVIOUS_STATUS[nextStatus];

  if (!expectedCurrentStatus) {
    const existing = await findIncidentStateForError(incidentId, 'status createdBy assignedTo');
    if (!existing) {
      throw new AppError('Incident not found', 404);
    }
    if (!isAuthorizedStatusActor(existing, currentUserId)) {
      throw new AppError(
        'Only the incident creator or assigned developer can update incident status',
        403
      );
    }
    throw new AppError(`Invalid status transition from ${existing.status} to ${nextStatus}`, 400);
  }

  let conditionalFilter = {
    _id: incidentId,
    status: expectedCurrentStatus,
    $or: [{ createdBy: currentUserId }, { assignedTo: currentUserId }],
  };
  let updateSet;

  if (nextStatus === 'Investigating') {
    updateSet = {
      status: 'Investigating',
      resolvedAt: null,
      closedAt: null,
    };
  } else if (nextStatus === 'Resolved') {
    const notes = typeof payload.resolutionNotes === 'string' ? payload.resolutionNotes.trim() : '';
    if (!notes) {
      throw new AppError('Resolution notes are required when resolving an incident', 400);
    }
    updateSet = {
      status: 'Resolved',
      resolutionNotes: notes,
      resolvedAt: new Date(),
      closedAt: null,
    };
  } else if (nextStatus === 'Closed') {
    const currentSnapshot = await findIncidentStateForError(
      incidentId,
      'status createdBy assignedTo resolvedAt'
    );
    if (!currentSnapshot) {
      throw new AppError('Incident not found', 404);
    }
    if (!isAuthorizedStatusActor(currentSnapshot, currentUserId)) {
      throw new AppError(
        'Only the incident creator or assigned developer can update incident status',
        403
      );
    }
    if (currentSnapshot.status !== 'Resolved') {
      if (currentSnapshot.status === 'Closed') {
        throw new AppError('Incident status was already updated concurrently', 409);
      }
      throw new AppError(
        `Invalid status transition from ${currentSnapshot.status} to ${nextStatus}`,
        400
      );
    }

    const closedAt = computeStrictClosedAt(currentSnapshot.resolvedAt);
    conditionalFilter = {
      _id: incidentId,
      status: 'Resolved',
      resolvedAt: currentSnapshot.resolvedAt,
      $or: [{ createdBy: currentUserId }, { assignedTo: currentUserId }],
    };
    updateSet = {
      status: 'Closed',
      closedAt,
    };
  }

  // Atomic conditional status transition verified against expected status & ownership.
  const updated = await Incident.findOneAndUpdate(
    conditionalFilter,
    { $set: updateSet },
    { returnDocument: 'after', runValidators: true }
  )
    .populate('createdBy', SAFE_USER_SELECT)
    .populate('assignedTo', SAFE_USER_SELECT)
    .lean();

  if (updated) {
    return formatIncident(updated);
  }

  const existing = await findIncidentStateForError(incidentId, 'status createdBy assignedTo');
  if (!existing) {
    throw new AppError('Incident not found', 404);
  }
  if (!isAuthorizedStatusActor(existing, currentUserId)) {
    throw new AppError(
      'Only the incident creator or assigned developer can update incident status',
      403
    );
  }
  if (existing.status === nextStatus) {
    throw new AppError('Incident status was already updated concurrently', 409);
  }

  throw new AppError(`Invalid status transition from ${existing.status} to ${nextStatus}`, 400);
};

export const deleteIncident = async (incidentId, currentUser) => {
  if (!currentUser?.id) {
    throw new AppError('Authentication required', 401);
  }

  const currentUserId = String(currentUser.id);

  // Atomic conditional delete: verifies ID, creator ownership, and Open status in one operation.
  const result = await Incident.deleteOne({
    _id: incidentId,
    createdBy: currentUserId,
    status: 'Open',
  });

  if (result?.deletedCount === 1) {
    return { id: String(incidentId) };
  }

  const existing = await findIncidentStateForError(incidentId, 'createdBy status');
  if (!existing) {
    throw new AppError('Incident not found', 404);
  }
  if (extractUserId(existing.createdBy) !== currentUserId) {
    throw new AppError('Only the incident creator can delete an incident', 403);
  }
  if (existing.status !== 'Open') {
    throw new AppError('Only Open incidents can be deleted', 409);
  }

  throw new AppError('Incident state changed concurrently; deletion aborted', 409);
};
