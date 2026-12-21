export const INCIDENT_ENVIRONMENTS = Object.freeze(['Development', 'Staging', 'Production']);
export const INCIDENT_SEVERITIES = Object.freeze(['Low', 'Medium', 'High', 'Critical']);
export const INCIDENT_STATUSES = Object.freeze(['Open', 'Investigating', 'Resolved', 'Closed']);

export const ALLOWED_STATUS_TRANSITIONS = Object.freeze({
  Open: Object.freeze(['Investigating']),
  Investigating: Object.freeze(['Resolved']),
  Resolved: Object.freeze(['Closed']),
  Closed: Object.freeze([]),
});

export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_UTF8_BYTES = 72;

export const INCIDENT_FIELD_LIMITS = Object.freeze({
  titleMin: 3,
  titleMax: 120,
  descriptionMax: 3000,
  affectedServiceMin: 2,
  affectedServiceMax: 100,
  resolutionNotesMax: 3000,
  searchMax: 100,
});
