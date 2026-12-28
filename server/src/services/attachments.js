import { AppError, forbidden, invalidField, notFound } from '../lib/errors.js';
import { cleanFileName, detectType } from '../lib/files.js';
import { prisma } from '../lib/prisma.js';
import { recordActivity } from './activity.js';
import { changeProject } from './events.js';
import { lockProject } from './projects.js';

const MB = 1024 * 1024;
export const MAX_FILE_BYTES = 2 * MB;
const MAX_PROJECT_BYTES = 20 * MB;
/** Keeps files from filling a free database, which would stop the whole app. */
const MAX_TOTAL_BYTES = 200 * MB;

export const attachmentFields = {
  id: true,
  name: true,
  mimeType: true,
  size: true,
  createdAt: true,
  uploader: { select: { id: true, name: true } },
};

const totalSize = async (tx, where) =>
  (await tx.attachment.aggregate({ _sum: { size: true }, where }))._sum.size ?? 0;

const full = (message) => new AppError(413, 'STORAGE_FULL', message);

export function addAttachment(access, { name: rawName, content }) {
  const { userId, projectId, taskId, task } = access;
  if (!Buffer.isBuffer(content) || content.length === 0) {
    throw invalidField('file', 'The file is empty');
  }
  const name = cleanFileName(rawName);
  const mimeType = detectType(name, content);
  if (!mimeType) {
    throw invalidField(
      'file',
      'This file type is not supported. Use an image, PDF, Office, text, CSV or ZIP file.',
    );
  }
  return changeProject(access, { type: 'attachment.added', taskId }, async (tx) => {
    await lockProject(tx, projectId);
    if ((await totalSize(tx, { task: { projectId } })) + content.length > MAX_PROJECT_BYTES) {
      throw full('This project has reached its 20 MB limit for files. Delete some first.');
    }
    if ((await totalSize(tx)) + content.length > MAX_TOTAL_BYTES) {
      throw full('File storage is full. New files cannot be added right now.');
    }
    const attachment = await tx.attachment.create({
      data: {
        taskId,
        uploadedBy: userId,
        name,
        mimeType,
        size: content.length,
        content: { create: { data: content } },
      },
      select: attachmentFields,
    });
    await recordActivity(tx, {
      userId,
      projectId,
      taskId,
      action: 'attachment.added',
      metadata: { title: task.title, name },
    });
    return attachment;
  });
}

export async function readAttachment({ taskId }, id) {
  const attachment = await prisma.attachment.findFirst({
    where: { id, taskId },
    select: { name: true, mimeType: true, content: { select: { data: true } } },
  });
  if (!attachment?.content) throw notFound('File not found');
  const { content, ...details } = attachment;
  return { ...details, data: Buffer.from(content.data) };
}

export async function deleteAttachment(access, id) {
  const { userId, projectId, taskId, task, canManage } = access;
  const attachment = await prisma.attachment.findFirst({
    where: { id, taskId },
    select: { name: true, uploadedBy: true },
  });
  if (!attachment) throw notFound('File not found');
  if (!canManage && attachment.uploadedBy !== userId) {
    throw forbidden('You can only delete files you added');
  }
  await changeProject(access, { type: 'attachment.deleted', taskId }, async (tx) => {
    await tx.attachment.delete({ where: { id } });
    await recordActivity(tx, {
      userId,
      projectId,
      taskId,
      action: 'attachment.deleted',
      metadata: { title: task.title, name: attachment.name },
    });
  });
}
