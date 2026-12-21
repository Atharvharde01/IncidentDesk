import { body, param, query } from 'express-validator';
import mongoose from 'mongoose';
import {
  INCIDENT_ENVIRONMENTS,
  INCIDENT_SEVERITIES,
  INCIDENT_STATUSES,
} from '../models/Incident.js';

export const MAX_DESCRIPTION_LENGTH = 3000;
export const MAX_RESOLUTION_NOTES_LENGTH = 3000;
export const MAX_SEARCH_LENGTH = 100;
export const MAX_PAGE_LIMIT = 100;

const OBJECT_ID_HEX_REGEX = /^[0-9a-fA-F]{24}$/;

const CREATE_ALLOWED_FIELDS = Object.freeze([
  'title',
  'description',
  'affectedService',
  'environment',
  'severity',
  'assignedTo',
]);

const UPDATE_ALLOWED_FIELDS = Object.freeze([
  'title',
  'description',
  'affectedService',
  'environment',
  'severity',
  'assignedTo',
]);

const STATUS_UPDATE_ALLOWED_FIELDS = Object.freeze(['status', 'resolutionNotes']);

const VALID_SORT_VALUES = Object.freeze(['asc', 'desc', 'createdAt', '-createdAt']);

export const isCanonicalObjectId = (value) =>
  typeof value === 'string' &&
  OBJECT_ID_HEX_REGEX.test(value) &&
  mongoose.Types.ObjectId.isValid(value);

const createAllowedFieldsGuard = (allowedFields, { requireAtLeastOne = false } = {}) => {
  const allowedSet = new Set(allowedFields);

  return (req, res, next) => {
    if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
      return res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors: [{ field: 'body', message: 'Request body must be a JSON object' }],
      });
    }

    const keys = Object.keys(req.body);
    const disallowedKeys = keys.filter(
      (key) => !allowedSet.has(key) || key.startsWith('$') || key.startsWith('__')
    );

    if (disallowedKeys.length > 0) {
      return res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors: disallowedKeys.map((field) => ({
          field,
          message: `Field '${field}' is not allowed`,
        })),
      });
    }

    if (requireAtLeastOne && keys.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors: [{ field: 'body', message: 'At least one editable field must be provided' }],
      });
    }

    return next();
  };
};

export const incidentIdParamValidator = [
  param('id')
    .custom((value) => isCanonicalObjectId(value))
    .withMessage('Invalid incident id format'),
];

export const createIncidentValidators = [
  createAllowedFieldsGuard(CREATE_ALLOWED_FIELDS),

  body('title')
    .exists({ values: 'falsy' })
    .withMessage('Title is required')
    .bail()
    .isString()
    .withMessage('Title must be a string')
    .bail()
    .trim()
    .isLength({ min: 3, max: 120 })
    .withMessage('Title must be between 3 and 120 characters'),

  body('description')
    .exists({ values: 'falsy' })
    .withMessage('Description is required')
    .bail()
    .isString()
    .withMessage('Description must be a string')
    .bail()
    .trim()
    .isLength({ min: 1, max: MAX_DESCRIPTION_LENGTH })
    .withMessage(`Description must be between 1 and ${MAX_DESCRIPTION_LENGTH} characters`),

  body('affectedService')
    .exists({ values: 'falsy' })
    .withMessage('Affected service is required')
    .bail()
    .isString()
    .withMessage('Affected service must be a string')
    .bail()
    .trim()
    .isLength({ min: 2, max: 100 })
    .withMessage('Affected service must be between 2 and 100 characters'),

  body('environment')
    .optional()
    .isString()
    .withMessage('Environment must be a string')
    .bail()
    .isIn(INCIDENT_ENVIRONMENTS)
    .withMessage(`Environment must be one of: ${INCIDENT_ENVIRONMENTS.join(', ')}`),

  body('severity')
    .optional()
    .isString()
    .withMessage('Severity must be a string')
    .bail()
    .isIn(INCIDENT_SEVERITIES)
    .withMessage(`Severity must be one of: ${INCIDENT_SEVERITIES.join(', ')}`),

  body('assignedTo')
    .optional({ values: 'null' })
    .custom((value) => isCanonicalObjectId(value))
    .withMessage('Assigned user must be a valid MongoDB ObjectId'),
];

export const updateIncidentValidators = [
  createAllowedFieldsGuard(UPDATE_ALLOWED_FIELDS, { requireAtLeastOne: true }),

  body('title')
    .optional()
    .isString()
    .withMessage('Title must be a string')
    .bail()
    .trim()
    .isLength({ min: 3, max: 120 })
    .withMessage('Title must be between 3 and 120 characters'),

  body('description')
    .optional()
    .isString()
    .withMessage('Description must be a string')
    .bail()
    .trim()
    .isLength({ min: 1, max: MAX_DESCRIPTION_LENGTH })
    .withMessage(`Description must be between 1 and ${MAX_DESCRIPTION_LENGTH} characters`),

  body('affectedService')
    .optional()
    .isString()
    .withMessage('Affected service must be a string')
    .bail()
    .trim()
    .isLength({ min: 2, max: 100 })
    .withMessage('Affected service must be between 2 and 100 characters'),

  body('environment')
    .optional()
    .isString()
    .withMessage('Environment must be a string')
    .bail()
    .isIn(INCIDENT_ENVIRONMENTS)
    .withMessage(`Environment must be one of: ${INCIDENT_ENVIRONMENTS.join(', ')}`),

  body('severity')
    .optional()
    .isString()
    .withMessage('Severity must be a string')
    .bail()
    .isIn(INCIDENT_SEVERITIES)
    .withMessage(`Severity must be one of: ${INCIDENT_SEVERITIES.join(', ')}`),

  body('assignedTo')
    .optional({ values: 'null' })
    .custom((value) => isCanonicalObjectId(value))
    .withMessage('Assigned user must be a valid MongoDB ObjectId'),
];

export const updateIncidentStatusValidators = [
  createAllowedFieldsGuard(STATUS_UPDATE_ALLOWED_FIELDS),

  body('status')
    .exists({ values: 'falsy' })
    .withMessage('Status is required')
    .bail()
    .isString()
    .withMessage('Status must be a string')
    .bail()
    .isIn(INCIDENT_STATUSES)
    .withMessage(`Status must be one of: ${INCIDENT_STATUSES.join(', ')}`),

  body('resolutionNotes')
    .optional()
    .isString()
    .withMessage('Resolution notes must be a string')
    .bail()
    .trim()
    .isLength({ max: MAX_RESOLUTION_NOTES_LENGTH })
    .withMessage(`Resolution notes cannot exceed ${MAX_RESOLUTION_NOTES_LENGTH} characters`),

  body('resolutionNotes')
    .if(body('status').equals('Resolved'))
    .exists({ values: 'falsy' })
    .withMessage('Resolution notes are required when resolving an incident')
    .bail()
    .isString()
    .withMessage('Resolution notes must be a string')
    .bail()
    .trim()
    .isLength({ min: 1, max: MAX_RESOLUTION_NOTES_LENGTH })
    .withMessage(
      `Resolution notes must be between 1 and ${MAX_RESOLUTION_NOTES_LENGTH} characters`
    ),
];

export const listIncidentsValidators = [
  query('status')
    .optional()
    .isString()
    .withMessage('Status filter must be a string')
    .bail()
    .isIn(INCIDENT_STATUSES)
    .withMessage(`Status filter must be one of: ${INCIDENT_STATUSES.join(', ')}`),

  query('severity')
    .optional()
    .isString()
    .withMessage('Severity filter must be a string')
    .bail()
    .isIn(INCIDENT_SEVERITIES)
    .withMessage(`Severity filter must be one of: ${INCIDENT_SEVERITIES.join(', ')}`),

  query('environment')
    .optional()
    .isString()
    .withMessage('Environment filter must be a string')
    .bail()
    .isIn(INCIDENT_ENVIRONMENTS)
    .withMessage(`Environment filter must be one of: ${INCIDENT_ENVIRONMENTS.join(', ')}`),

  query('assignedTo')
    .optional()
    .custom((value) => value === 'unassigned' || isCanonicalObjectId(value))
    .withMessage('assignedTo filter must be a valid MongoDB ObjectId or "unassigned"'),

  query('createdBy')
    .optional()
    .custom((value) => isCanonicalObjectId(value))
    .withMessage('createdBy filter must be a valid MongoDB ObjectId'),

  query('search')
    .optional()
    .isString()
    .withMessage('Search query must be a string')
    .bail()
    .trim()
    .isLength({ max: MAX_SEARCH_LENGTH })
    .withMessage(`Search query cannot exceed ${MAX_SEARCH_LENGTH} characters`),

  query('page')
    .optional()
    .isInt({ min: 1 })
    .withMessage('Page must be an integer greater than or equal to 1')
    .toInt(),

  query('limit')
    .optional()
    .isInt({ min: 1, max: MAX_PAGE_LIMIT })
    .withMessage(`Limit must be an integer between 1 and ${MAX_PAGE_LIMIT}`)
    .toInt(),

  query('sort')
    .optional()
    .isString()
    .withMessage('Sort must be a string')
    .bail()
    .isIn(VALID_SORT_VALUES)
    .withMessage(`Sort must be one of: ${VALID_SORT_VALUES.join(', ')}`),
];
