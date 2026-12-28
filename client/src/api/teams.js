import { api, whenAwake } from './client.js';

const pick = (key) => (response) => response.data.data[key];

export const fetchTeams = () => api.get('/teams').then(pick('teams'));
export const createTeam = (input) => api.post('/teams', input).then(pick('team'));
export const fetchTeam = (id) => api.get(`/teams/${id}`).then(pick('team'));
export const updateTeam = (id, input) => api.patch(`/teams/${id}`, input).then(pick('team'));
export const deleteTeam = (id) => api.delete(`/teams/${id}`);
export const transferTeam = (id, userId) => api.post(`/teams/${id}/transfer`, { userId });

export const fetchMembers = (id) => api.get(`/teams/${id}/members`).then(pick('members'));
export const fetchWorkload = (id) => api.get(`/teams/${id}/workload`).then(pick('workload'));
export const changeRole = (id, userId, role) =>
  api.patch(`/teams/${id}/members/${userId}`, { role });
export const removeMember = (id, userId) => api.delete(`/teams/${id}/members/${userId}`);

export const fetchInvitations = (id) =>
  api.get(`/teams/${id}/invitations`).then(pick('invitations'));
export const createInvitation = (id, input) =>
  api.post(`/teams/${id}/invitations`, input).then((response) => response.data.data);
export const revokeInvitation = (id, invitationId) =>
  api.delete(`/teams/${id}/invitations/${invitationId}`);

export const previewInvitation = (token) =>
  whenAwake(() => api.post('/invitations/preview', { token })).then(pick('invitation'));
export const acceptInvitation = (token) =>
  api.post('/invitations/accept', { token }).then(pick('teamId'));
