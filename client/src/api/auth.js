import { api } from './client.js';

const user = (response) => response.data.data.user;

export const fetchMe = () => api.get('/auth/me').then(user);
export const login = (input) => api.post('/auth/login', input).then(user);
export const register = (input) => api.post('/auth/register', input).then(user);
/** The free server may need a minute to wake up. */
export const startDemo = (input) => api.post('/auth/demo', input, { timeout: 90_000 }).then(user);
export const logout = () => api.post('/auth/logout');
export const updateProfile = (input) => api.patch('/auth/me', input).then(user);
export const changePassword = (input) => api.put('/auth/me/password', input).then(user);
