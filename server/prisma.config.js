import 'dotenv/config';
import { defineConfig } from 'prisma/config';

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  // Read directly so `prisma generate` also works where no database is configured (CI, builds).
  datasource: { url: process.env.DATABASE_URL ?? '' },
});
