import { api, whenAwake } from './client.js';

const user = (response) => response.data.data.user;

export const fetchMe = (onWaiting) => whenAwake(() => api.get('/auth/me'), onWaiting).then(user);
export const login = (input) => whenAwake(() => api.post('/auth/login', input)).then(user);
export const register = (input) => api.post('/auth/register', input).then(user);
export const startDemo = () => whenAwake(() => api.post('/auth/demo')).then(user);
export const logout = () => api.post('/auth/logout');
export const updateProfile = (input) => api.patch('/auth/me', input).then(user);
export const changePassword = (input) => api.put('/auth/me/password', input).then(user);
