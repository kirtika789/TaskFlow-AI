import { api } from './client.js';

const pick = (key) => (response) => response.data.data[key];

export const fetchAIStatus = () => api.get('/ai/status').then(pick('configured'));
/** Allows for the backup model being tried after the first one times out. */
export const generatePlan = (input) =>
  api.post('/ai/task-breakdown', input, { timeout: 100_000 }).then(pick('generation'));
export const fetchPlans = (page) =>
  api.get('/ai/history', { params: { page } }).then((response) => response.data.data);
export const fetchPlan = (id) => api.get(`/ai/history/${id}`).then(pick('generation'));
export const addPlanTasks = (id, input) =>
  api.post(`/ai/history/${id}/tasks`, input).then((response) => response.data.data);
