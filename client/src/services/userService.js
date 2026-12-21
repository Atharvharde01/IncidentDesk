import api from './api';

export const fetchAssignees = async () => {
  const response = await api.get('/users/assignees');
  return response.data;
};
