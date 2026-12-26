import { api } from './client.js';

const pick = (key) => (response) => response.data.data[key];

export const fetchProjects = () => api.get('/projects').then(pick('projects'));
export const createProject = (input) => api.post('/projects', input).then(pick('project'));
export const fetchProject = (id) => api.get(`/projects/${id}`).then(pick('project'));
export const updateProject = (id, input) =>
  api.patch(`/projects/${id}`, input).then(pick('project'));
export const deleteProject = (id) => api.delete(`/projects/${id}`);

export const fetchProjectMembers = (id) => api.get(`/projects/${id}/members`).then(pick('members'));
export const addProjectMember = (id, input) => api.post(`/projects/${id}/members`, input);
export const changeProjectRole = (id, userId, role) =>
  api.patch(`/projects/${id}/members/${userId}`, { role });
export const removeProjectMember = (id, userId) => api.delete(`/projects/${id}/members/${userId}`);
export const fetchActivity = (id, cursor) =>
  api.get(`/projects/${id}/activity`, { params: { cursor } }).then((r) => r.data.data);
