/** Call inside the transaction that makes the change, so the log cannot disagree with it. */
export const recordActivity = (tx, { userId, projectId, taskId, action, metadata }) =>
  tx.activityLog.create({ data: { userId, projectId, taskId, action, metadata } });
