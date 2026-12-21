import {
  INCIDENT_ENVIRONMENTS,
  INCIDENT_FIELD_LIMITS,
  INCIDENT_SEVERITIES,
  PASSWORD_MAX_UTF8_BYTES,
  PASSWORD_MIN_LENGTH,
} from './constants';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const getUtf8ByteLength = (value) => {
  if (typeof value !== 'string') {
    return 0;
  }
  return new TextEncoder().encode(value).length;
};

export const validateEmail = (email) => {
  const trimmed = typeof email === 'string' ? email.trim() : '';
  if (!trimmed) {
    return 'Email is required';
  }
  if (!EMAIL_REGEX.test(trimmed)) {
    return 'Please enter a valid email address';
  }
  return null;
};

export const validatePassword = (password) => {
  if (typeof password !== 'string' || password.length === 0) {
    return 'Password is required';
  }
  if (password.length < PASSWORD_MIN_LENGTH) {
    return `Password must be at least ${PASSWORD_MIN_LENGTH} characters long`;
  }
  if (getUtf8ByteLength(password) > PASSWORD_MAX_UTF8_BYTES) {
    return `Password cannot exceed ${PASSWORD_MAX_UTF8_BYTES} UTF-8 bytes`;
  }
  return null;
};

export const validateLoginForm = ({ email, password }) => {
  const errors = {};
  const emailError = validateEmail(email);
  if (emailError) {
    errors.email = emailError;
  }

  const passwordError = validatePassword(password);
  if (passwordError) {
    errors.password = passwordError;
  }

  return errors;
};

export const validateRegisterForm = ({ name, email, password, confirmPassword }) => {
  const errors = {};
  const trimmedName = typeof name === 'string' ? name.trim() : '';

  if (!trimmedName) {
    errors.name = 'Name is required';
  } else if (trimmedName.length < 2 || trimmedName.length > 80) {
    errors.name = 'Name must be between 2 and 80 characters';
  }

  const emailError = validateEmail(email);
  if (emailError) {
    errors.email = emailError;
  }

  const passwordError = validatePassword(password);
  if (passwordError) {
    errors.password = passwordError;
  }

  if (!confirmPassword) {
    errors.confirmPassword = 'Please confirm your password';
  } else if (password !== confirmPassword) {
    errors.confirmPassword = 'Passwords do not match';
  }

  return errors;
};

export const validateForgotPasswordForm = ({ email }) => {
  const errors = {};
  const emailError = validateEmail(email);
  if (emailError) {
    errors.email = emailError;
  }
  return errors;
};

export const validateResetPasswordForm = ({ newPassword, confirmPassword }) => {
  const errors = {};
  const passwordError = validatePassword(newPassword);
  if (passwordError) {
    errors.newPassword = passwordError;
  }

  if (!confirmPassword) {
    errors.confirmPassword = 'Please confirm your new password';
  } else if (newPassword !== confirmPassword) {
    errors.confirmPassword = 'Passwords do not match';
  }

  return errors;
};

export const validateIncidentForm = ({
  title,
  description,
  affectedService,
  environment,
  severity,
}) => {
  const errors = {};
  const trimmedTitle = typeof title === 'string' ? title.trim() : '';
  const trimmedDescription = typeof description === 'string' ? description.trim() : '';
  const trimmedService = typeof affectedService === 'string' ? affectedService.trim() : '';

  if (!trimmedTitle) {
    errors.title = 'Incident title is required';
  } else if (
    trimmedTitle.length < INCIDENT_FIELD_LIMITS.titleMin ||
    trimmedTitle.length > INCIDENT_FIELD_LIMITS.titleMax
  ) {
    errors.title = `Title must be between ${INCIDENT_FIELD_LIMITS.titleMin} and ${INCIDENT_FIELD_LIMITS.titleMax} characters`;
  }

  if (!trimmedDescription) {
    errors.description = 'Incident description is required';
  } else if (trimmedDescription.length > INCIDENT_FIELD_LIMITS.descriptionMax) {
    errors.description = `Description cannot exceed ${INCIDENT_FIELD_LIMITS.descriptionMax} characters`;
  }

  if (!trimmedService) {
    errors.affectedService = 'Affected service is required';
  } else if (
    trimmedService.length < INCIDENT_FIELD_LIMITS.affectedServiceMin ||
    trimmedService.length > INCIDENT_FIELD_LIMITS.affectedServiceMax
  ) {
    errors.affectedService = `Affected service must be between ${INCIDENT_FIELD_LIMITS.affectedServiceMin} and ${INCIDENT_FIELD_LIMITS.affectedServiceMax} characters`;
  }

  if (!INCIDENT_ENVIRONMENTS.includes(environment)) {
    errors.environment = 'Select a valid deployment environment';
  }

  if (!INCIDENT_SEVERITIES.includes(severity)) {
    errors.severity = 'Select a valid incident severity';
  }

  return errors;
};

export const validateResolutionNotes = (notes) => {
  const trimmed = typeof notes === 'string' ? notes.trim() : '';
  if (!trimmed) {
    return 'Resolution notes are required before marking an incident as Resolved';
  }
  if (trimmed.length > INCIDENT_FIELD_LIMITS.resolutionNotesMax) {
    return `Resolution notes cannot exceed ${INCIDENT_FIELD_LIMITS.resolutionNotesMax} characters`;
  }
  return null;
};
