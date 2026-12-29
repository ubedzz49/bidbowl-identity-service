import pg from 'pg';
import type { Logger } from 'pino';
import type { Config } from '../config.js';

export function createPool({ schema, ...connection }: Config['db'], log: Logger): pg.Pool {
  const pool = new pg.Pool({
    ...connection,
    max: 10,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 5_000,
    statement_timeout: 10_000,
    application_name: 'identity-service',
    options: `-c search_path=${schema}`,
  });
  pool.on('error', (err) => log.warn({ err: err.message }, 'idle database connection dropped'));
  return pool;
}
