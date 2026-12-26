import 'dotenv/config';

// Never fall back to DATABASE_URL: tests write data and must not touch development records.
if (!process.env.TEST_DATABASE_URL) {
  throw new Error('TEST_DATABASE_URL is required to run tests (see server/.env.example)');
}
process.env.NODE_ENV = 'test';
// Tests replace fetch and must never spend the real quota.
process.env.GEMINI_API_KEY = 'test-key';
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
