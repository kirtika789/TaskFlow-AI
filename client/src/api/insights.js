import { api } from './client.js';

const data = (response) => response.data.data;

/** `projectId` wins over `teamId`. With neither, covers everything the person can open. */
export const fetchAnalytics = ({ teamId, projectId } = {}) =>
  (projectId
    ? api.get(`/analytics/projects/${projectId}`)
    : api.get('/analytics/overview', { params: { teamId } })
  ).then((response) => data(response).analytics);
export const fetchCalendar = (params) => api.get('/calendar', { params }).then(data);
export const search = (q) => api.get('/search', { params: { q } }).then(data);
export const searchTasks = (params) => api.get('/search/tasks', { params }).then(data);
export const fetchSearchOptions = () => api.get('/search/options').then(data);

export const fetchCalendarLink = () => api.get('/calendar/feed').then(data);
export const createCalendarLink = () => api.post('/calendar/feed').then(data);
export const removeCalendarLink = () => api.delete('/calendar/feed');
