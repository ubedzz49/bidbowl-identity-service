import { randomUUID } from 'node:crypto';
import type pg from 'pg';
import { pino } from 'pino';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { GuestLogin } from '../../src/application/guestLogin.js';
import { runMigrations } from '../../src/infra/db/migrate.js';
import { createPool } from '../../src/infra/db/pool.js';
import { HmacSecretHasher } from '../../src/infra/hmacSecretHasher.js';
import { PgUserRepository } from '../../src/infra/pgUserRepository.js';
import { fakeTokens, SECRET } from '../fakes.js';

const url = process.env.TEST_DATABASE_URL;
if (!url) process.stderr.write('SKIPPED: identity Postgres integration tests need TEST_DATABASE_URL' + '\n');

describe.skipIf(!url)('Postgres user repository', () => {
  const schema = `test_identity_${Date.now()}`;
  const log = pino({ level: 'silent' });
  let db: pg.Pool;
  let users: PgUserRepository;

  beforeAll(async () => {
    const u = new URL(url!);
    db = createPool(
      {
        host: u.hostname,
        port: Number(u.port || 5432),
        database: u.pathname.slice(1),
        user: decodeURIComponent(u.username),
        password: decodeURIComponent(u.password),
        schema,
      },
      log,
    );
    await Promise.all([runMigrations(db, schema, log), runMigrations(db, schema, log)]);
    users = new PgUserRepository(db);
  });

  afterAll(async () => {
    await db.query(`DROP SCHEMA "${schema}" CASCADE`);
    await db.end();
  });

  const newUser = () => ({ id: randomUUID(), name: 'Night Owls', avatar: 'a' });

  it('applies each migration once', async () => {
    await runMigrations(db, schema, log);
    const { rows } = await db.query('SELECT name FROM schema_migrations');
    expect(rows).toEqual([{ name: '001_users.sql' }]);
  });

  it('inserts, finds and updates a guest', async () => {
    const device = randomUUID();
    const user = await users.insertGuest(newUser(), device, { hash: 'h', salt: 's' });
    expect(user).toMatchObject({ kind: 'guest', name: 'Night Owls' });
    expect((await users.findGuest(device))?.secret).toEqual({ hash: 'h', salt: 's' });
    expect(await users.insertGuest(newUser(), device, { hash: 'x', salt: 'y' })).toBeNull();
    expect(await users.update(user!.id, { avatar: 'b' })).toMatchObject({ name: 'Night Owls', avatar: 'b' });
    expect(await users.findById(user!.id)).toMatchObject({ avatar: 'b' });
    expect(await users.update(randomUUID(), { avatar: 'b' })).toBeNull();
  });

  it('keeps one account per CrazyGames user', async () => {
    const id = `cg-${randomUUID()}`;
    const first = await users.insertCrazyGames(newUser(), id);
    expect(await users.insertCrazyGames(newUser(), id)).toBeNull();
    expect((await users.findByCrazyGamesId(id))?.id).toBe(first?.id);
  });

  it('creates exactly one account when many first logins race', async () => {
    let n = 0;
    const login = new GuestLogin(users, new HmacSecretHasher(), fakeTokens, { next: randomUUID }, () => n++ % 5);
    const credentials = { deviceId: randomUUID(), deviceSecret: SECRET };
    const sessions = await Promise.all(Array.from({ length: 10 }, () => login.execute(credentials)));
    expect(new Set(sessions.map((s) => s.user.id)).size).toBe(1);
  });
});
