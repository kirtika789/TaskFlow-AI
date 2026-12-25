import { randomBytes } from 'node:crypto';
import bcrypt from 'bcrypt';
import { z } from 'zod';
import { env } from '../config/env.js';

const ROUNDS = env.NODE_ENV === 'test' ? 4 : 12;

// bcrypt ignores everything after 72 bytes, so longer passwords are refused instead.
export const newPasswordSchema = z
  .string({ error: 'Enter a password' })
  .min(8, 'Use at least 8 characters')
  .refine((value) => Buffer.byteLength(value) <= 72, 'That password is too long');

export const hashPassword = (password) => bcrypt.hash(password, ROUNDS);

const placeholderHash = hashPassword(randomBytes(16).toString('hex'));

/** Does the same work when the account does not exist, so timing does not reveal it. */
export async function verifyPassword(password, hash) {
  const matches = await bcrypt.compare(password, hash ?? (await placeholderHash));
  return Boolean(hash) && matches;
}
