import { randomInt, randomUUID } from 'node:crypto';
import { CrazyGamesLogin } from './application/crazyGamesLogin.js';
import { GuestLogin } from './application/guestLogin.js';
import { Profile } from './application/profile.js';
import { buildApp } from './http/app.js';
import { loadConfig } from './infra/config.js';
import { CrazyGamesVerifier } from './infra/crazyGamesVerifier.js';
import { runMigrations } from './infra/db/migrate.js';
import { createPool } from './infra/db/pool.js';
import { HmacSecretHasher } from './infra/hmacSecretHasher.js';
import { JwtTokenIssuer } from './infra/jwtTokenIssuer.js';
import { createLogger } from './infra/logger.js';
import { PgUserRepository } from './infra/pgUserRepository.js';

const config = loadConfig(process.env);
const log = createLogger(config.logLevel);
const db = createPool(config.db, log);
await runMigrations(db, config.db.schema, log);

const users = new PgUserRepository(db);
const tokens = new JwtTokenIssuer(config.jwtSecret);
const ids = { next: () => randomUUID() };
const random = (max: number) => randomInt(max);

const app = buildApp({
  guestLogin: new GuestLogin(users, new HmacSecretHasher(), tokens, ids, random),
  crazyGamesLogin: new CrazyGamesLogin(
    users,
    new CrazyGamesVerifier({ gameId: config.crazyGamesGameId }),
    tokens,
    ids,
    random,
  ),
  profile: new Profile(users),
  ready: async () => {
    await db.query('SELECT 1');
  },
  logger: log,
});

let closing = false;
async function shutdown(signal: string): Promise<void> {
  if (closing) return;
  closing = true;
  log.info({ signal }, 'shutting down');
  setTimeout(() => process.exit(1), 10_000).unref();
  await app.close();
  await db.end();
  process.exit(0);
}
process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('SIGINT', () => void shutdown('SIGINT'));

await app.listen({ host: '0.0.0.0', port: config.port });
