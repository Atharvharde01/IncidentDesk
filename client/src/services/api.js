import axios from 'axios';

export const TOKEN_STORAGE_KEY = 'incidentdesk_access_token';

const PUBLIC_AUTH_PATHS = [
  '/auth/login',
  '/auth/register',
  '/auth/forgot-password',
  '/auth/reset-password',
];

let unauthorizedCallback = null;

export const getStoredToken = () => {
  try {
    return window.sessionStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
};

export const setStoredToken = (token) => {
  try {
    if (token) {
      window.sessionStorage.setItem(TOKEN_STORAGE_KEY, token);
    } else {
      window.sessionStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  } catch {
    // Ignore storage unavailability in restricted browser contexts
  }
};

export const clearStoredToken = () => {
  try {
    window.sessionStorage.removeItem(TOKEN_STORAGE_KEY);
  } catch {
    // Ignore storage unavailability
  }
};

export const setUnauthorizedHandler = (handler) => {
  unauthorizedCallback = typeof handler === 'function' ? handler : null;
};

export class ApiError extends Error {
  constructor(message, { status = null, errors = [], isNetworkError = false } = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.errors = Array.isArray(errors) ? errors : [];
    this.isNetworkError = Boolean(isNetworkError);
  }
}

const isPublicAuthRequest = (url = '') => PUBLIC_AUTH_PATHS.some((path) => url.includes(path));

const getFriendlyStatusMessage = (status, serverMessage) => {
  if (serverMessage && typeof serverMessage === 'string' && serverMessage.trim()) {
    return serverMessage.trim();
  }
  switch (status) {
    case 400:
      return 'Please check the submitted information and try again.';
    case 401:
      return 'Your session has expired or is invalid. Please sign in again.';
    case 403:
      return 'You do not have permission to perform this action.';
    case 404:
      return 'The requested resource could not be found.';
    case 409:
      return 'This action conflicts with the current resource state.';
    case 429:
      return 'Too many requests. Please wait a moment and try again.';
    case 503:
      return 'Service is temporarily unavailable. Please try again shortly.';
    default:
      return 'An unexpected server error occurred. Please try again.';
  }
};

export const resolveApiBaseUrl = (rawUrl = import.meta.env.VITE_API_URL) => {
  if (typeof rawUrl === 'string' && rawUrl.trim() !== '') {
    return rawUrl.trim().replace(/\/+$/, '');
  }
  return 'http://localhost:5000/api';
};

const api = axios.create({
  baseURL: resolveApiBaseUrl(),
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use((config) => {
  const token = getStoredToken();
  if (token) {
    config.headers = config.headers || {};
    if (!config.headers.Authorization) {
      config.headers.Authorization = `Bearer ${token}`;
    }
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error?.response?.status ?? null;
    const responseData = error?.response?.data;
    const requestUrl = error?.config?.url || '';
    const isNetworkError = !error?.response;

    if (status === 401 && !isPublicAuthRequest(requestUrl) && getStoredToken()) {
      clearStoredToken();
      if (unauthorizedCallback) {
        unauthorizedCallback();
      }
    }

    const message = isNetworkError
      ? 'Unable to reach the IncidentDesk server. Check your connection and try again.'
      : getFriendlyStatusMessage(status, responseData?.message);

    return Promise.reject(
      new ApiError(message, {
        status,
        errors: Array.isArray(responseData?.errors) ? responseData.errors : [],
        isNetworkError,
      })
    );
  }
);

export default api;
