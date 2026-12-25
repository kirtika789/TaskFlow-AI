import { api } from './client.js';

/** The API answers 503 with a normal body when the database is down, so accept both. */
export async function fetchHealth(signal) {
  const response = await api.get('/health', {
    signal,
    validateStatus: (status) => status === 200 || status === 503,
  });
  // A proxy can also answer 503, without our body.
  if (!response.data?.data?.services) throw new Error('Unexpected health response');
  return response.data.data;
}
