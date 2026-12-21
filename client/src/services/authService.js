import api from './api';

export const registerAccount = async (payload) => {
  const response = await api.post('/auth/register', payload);
  return response.data;
};

export const loginAccount = async (payload) => {
  const response = await api.post('/auth/login', payload);
  return response.data;
};

export const fetchCurrentUser = async () => {
  const response = await api.get('/auth/me');
  return response.data;
};

export const updateCurrentUserProfileRequest = async (payload) => {
  const response = await api.patch('/auth/me', payload);
  return response.data;
};

export const forgotPasswordRequest = async (payload) => {
  const response = await api.post('/auth/forgot-password', payload);
  return response.data;
};

export const resetPasswordRequest = async (payload) => {
  const response = await api.post('/auth/reset-password', payload);
  return response.data;
};
