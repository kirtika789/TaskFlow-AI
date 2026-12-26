import { api } from './client.js';

const data = (response) => response.data.data;

export const fetchNotifications = (params) => api.get('/notifications', { params }).then(data);
export const markRead = (id) => api.patch(`/notifications/${id}/read`).then(data);
export const markAllRead = () => api.patch('/notifications/read-all').then(data);
export const fetchSocketToken = () =>
  api.get('/auth/socket-token').then((response) => response.data.data.token);
