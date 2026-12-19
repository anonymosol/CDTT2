import { Pool } from 'pg';
import { env } from '../config/env';

export const dbPool = new Pool({
  host: env.DATABASE_HOST,
  port: env.DATABASE_PORT,
  database: env.DATABASE_NAME,
  user: env.DATABASE_USER,
  password: env.DATABASE_PASSWORD || undefined,
  max: 10,
  connectionTimeoutMillis: 5000,
  idleTimeoutMillis: 30_000,
});

dbPool.on('error', () => {
  console.error('Unexpected error from an idle PostgreSQL client.');
});
