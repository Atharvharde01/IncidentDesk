import api from './api';

export const fetchIncidents = async (params = {}) => {
  const response = await api.get('/incidents', { params });
  return response.data;
};

export const fetchIncidentById = async (id) => {
  const response = await api.get(`/incidents/${id}`);
  return response.data;
};

export const createIncidentRequest = async (payload) => {
  const response = await api.post('/incidents', payload);
  return response.data;
};

export const updateIncidentRequest = async (id, payload) => {
  const response = await api.patch(`/incidents/${id}`, payload);
  return response.data;
};

export const updateIncidentStatusRequest = async (id, payload) => {
  const response = await api.patch(`/incidents/${id}/status`, payload);
  return response.data;
};

export const deleteIncidentRequest = async (id) => {
  const response = await api.delete(`/incidents/${id}`);
  return response.data;
};
