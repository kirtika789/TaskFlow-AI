import axios from 'axios';

export const api = axios.create({ baseURL: '/api', withCredentials: true, timeout: 15_000 });

/** Turns any request failure into a message that can be shown to the user. */
export function getErrorMessage(error) {
  const message = error.response?.data?.error?.message;
  if (message) return message;
  if (error.code === 'ECONNABORTED') return 'The server took too long to respond.';
  return 'The server could not be reached. Check that the API is running.';
}
