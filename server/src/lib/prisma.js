import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';
import { env } from '../config/env.js';

const adapter = new PrismaPg({
  connectionString: env.DATABASE_URL,
  // The adapter sends and reads times without an offset, so PostgreSQL would apply its own zone.
  options: '-c TimeZone=UTC',
  max: 10,
  connectionTimeoutMillis: 10_000,
});

export const prisma = new PrismaClient({ adapter });

export async function isDatabaseReady() {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return true;
  } catch {
    return false;
  }
}
