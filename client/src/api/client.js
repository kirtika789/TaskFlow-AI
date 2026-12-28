import axios from 'axios';

export const api = axios.create({ baseURL: '/api', withCredentials: true, timeout: 15_000 });

let socketId;
/** Identifies this tab, so the server does not announce its own changes back to it. */
export const setSocketId = (id) => {
  socketId = id;
};
api.interceptors.request.use((config) => {
  if (socketId) config.headers.set('X-Socket-Id', socketId);
  return config;
});

let handleSessionEnd = () => {};
export const onSessionEnd = (handler) => {
  handleSessionEnd = handler;
};

api.interceptors.response.use(undefined, (error) => {
  // A 401 from login means wrong credentials; anywhere else the session has ended.
  if (error.response?.status === 401 && error.config.url !== '/auth/login') handleSessionEnd();
  return Promise.reject(error);
});

/** The server could not answer, as opposed to answering "no". Trying again may work. */
export const isTemporary = (error) =>
  !error.response || error.response.status >= 500 || error.response.status === 429;

/** Turns any request failure into a message that can be shown to the user. */
export function getErrorMessage(error) {
  const message = error.response?.data?.error?.message;
  if (message) return message;
  if (error.code === 'ECONNABORTED') return 'The server took too long to respond.';
  return 'The server could not be reached. Please try again in a minute.';
}

const WAKE_UP_MS = 90_000;
const RETRY_AFTER_MS = 3_000;

/**
 * The free server sleeps when nobody uses it. Until it is awake, requests time out or get an
 * error page from the hosting service instead of an answer from the API, so this tries again.
 * Only for requests that are safe to send twice.
 */
export async function whenAwake(send, onWaiting = () => {}) {
  const giveUpAt = Date.now() + WAKE_UP_MS;
  for (;;) {
    try {
      return await send();
    } catch (error) {
      const answered = error.response?.data?.error || error.response?.status < 500;
      if (answered || Date.now() > giveUpAt) throw error;
      onWaiting();
      await new Promise((resolve) => setTimeout(resolve, RETRY_AFTER_MS));
    }
  }
}

/** Validation messages from the API, keyed by field name. Keeps the first one per field. */
export function getFieldErrors(error) {
  const messages = {};
  for (const { field, message } of error.response?.data?.error?.details ?? []) {
    if (field) messages[field] ??= message;
  }
  return messages;
}
