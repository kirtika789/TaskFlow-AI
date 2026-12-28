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

export const fetchReports = (id) =>
  api.get(`/projects/${id}/reports`).then((response) => response.data.data.reports);
/** Allows for the backup model being tried after the first one times out. */
export const generateReport = (id) =>
  api
    .post(`/projects/${id}/reports`, undefined, { timeout: 100_000 })
    .then((response) => response.data.data.report);
export const deleteReport = (id, reportId) => api.delete(`/projects/${id}/reports/${reportId}`);

/** The complete list, in order. An empty one brings back the standard columns. */
export const saveColumns = (id, columns) => api.put(`/projects/${id}/columns`, { columns });
