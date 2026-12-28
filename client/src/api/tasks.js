import { api } from './client.js';

const pick = (key) => (response) => response.data.data[key];

export const fetchProjectTasks = (projectId) =>
  api.get(`/projects/${projectId}/tasks`).then(pick('tasks'));
export const fetchMyTasks = (params) =>
  api.get('/tasks', { params }).then((response) => response.data.data);
/** Every page of the same search, for exports. */
export async function fetchAllPages(fetchPage, params) {
  const tasks = [];
  for (let page = 1; ; page += 1) {
    const result = await fetchPage({ ...params, page, pageSize: 100 });
    tasks.push(...result.tasks);
    if (result.tasks.length === 0 || page * 100 >= result.total) return tasks;
  }
}
export const createTask = (projectId, input) =>
  api.post(`/projects/${projectId}/tasks`, input).then(pick('task'));
export const fetchTask = (id) => api.get(`/tasks/${id}`).then(pick('task'));
export const updateTask = (id, input) => api.patch(`/tasks/${id}`, input).then(pick('task'));
export const moveTask = (id, input) => api.post(`/tasks/${id}/move`, input).then(pick('task'));
export const deleteTask = (id) => api.delete(`/tasks/${id}`);

export const addDependency = (taskId, dependsOnId) =>
  api.post(`/tasks/${taskId}/dependencies`, { dependsOnId });
export const removeDependency = (taskId, dependsOnId) =>
  api.delete(`/tasks/${taskId}/dependencies/${dependsOnId}`);

export const attachmentUrl = (taskId, id) => `/api/tasks/${taskId}/attachments/${id}`;
export const uploadAttachment = (taskId, file) =>
  api.post(`/tasks/${taskId}/attachments`, file, {
    params: { name: file.name },
    headers: { 'Content-Type': 'application/octet-stream' },
    // Slow connections need longer than other requests.
    timeout: 60_000,
  });
export const deleteAttachment = (taskId, id) => api.delete(`/tasks/${taskId}/attachments/${id}`);

export const createSubtask = (taskId, title) => api.post(`/tasks/${taskId}/subtasks`, { title });
export const updateSubtask = (taskId, id, input) =>
  api.patch(`/tasks/${taskId}/subtasks/${id}`, input);
export const deleteSubtask = (taskId, id) => api.delete(`/tasks/${taskId}/subtasks/${id}`);

export const fetchComments = (taskId, cursor) =>
  api.get(`/tasks/${taskId}/comments`, { params: { cursor } }).then((r) => r.data.data);
export const createComment = (taskId, content) =>
  api.post(`/tasks/${taskId}/comments`, { content }).then(pick('comment'));
export const deleteComment = (taskId, id) => api.delete(`/tasks/${taskId}/comments/${id}`);
