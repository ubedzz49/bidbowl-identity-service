import type pg from 'pg';
import type { NewUser, ProfileChanges, SecretDigest, UserRepository } from '../application/ports.js';
import type { User, UserKind } from '../domain/user.js';

interface Row {
  id: string;
  kind: UserKind;
  name: string;
  avatar: string;
  created_at: Date;
}

const COLUMNS = 'id, kind, name, avatar, created_at';

const toUser = (r: Row): User => ({ id: r.id, kind: r.kind, name: r.name, avatar: r.avatar, createdAt: r.created_at });

export class PgUserRepository implements UserRepository {
  constructor(private readonly db: pg.Pool) {}

  async findById(id: string): Promise<User | null> {
    return this.one(`SELECT ${COLUMNS} FROM users WHERE id = $1`, [id]);
  }

  async findGuest(deviceId: string): Promise<{ user: User; secret: SecretDigest } | null> {
    const { rows } = await this.db.query<Row & { secret_hash: string; secret_salt: string }>(
      `SELECT ${COLUMNS}, secret_hash, secret_salt FROM users WHERE device_id = $1`,
      [deviceId],
    );
    const row = rows[0];
    return row ? { user: toUser(row), secret: { hash: row.secret_hash, salt: row.secret_salt } } : null;
  }

  async findByCrazyGamesId(crazyGamesId: string): Promise<User | null> {
    return this.one(`SELECT ${COLUMNS} FROM users WHERE crazygames_id = $1`, [crazyGamesId]);
  }

  async insertGuest(user: NewUser, deviceId: string, secret: SecretDigest): Promise<User | null> {
    return this.one(
      `INSERT INTO users (id, kind, name, avatar, device_id, secret_hash, secret_salt)
       VALUES ($1, 'guest', $2, $3, $4, $5, $6)
       ON CONFLICT (device_id) DO NOTHING RETURNING ${COLUMNS}`,
      [user.id, user.name, user.avatar, deviceId, secret.hash, secret.salt],
    );
  }

  async insertCrazyGames(user: NewUser, crazyGamesId: string): Promise<User | null> {
    return this.one(
      `INSERT INTO users (id, kind, name, avatar, crazygames_id)
       VALUES ($1, 'crazygames', $2, $3, $4)
       ON CONFLICT (crazygames_id) DO NOTHING RETURNING ${COLUMNS}`,
      [user.id, user.name, user.avatar, crazyGamesId],
    );
  }

  async update(id: string, changes: ProfileChanges): Promise<User | null> {
    return this.one(
      `UPDATE users SET name = COALESCE($2, name), avatar = COALESCE($3, avatar) WHERE id = $1 RETURNING ${COLUMNS}`,
      [id, changes.name ?? null, changes.avatar ?? null],
    );
  }

  private async one(sql: string, params: unknown[]): Promise<User | null> {
    const { rows } = await this.db.query<Row>(sql, params);
    return rows[0] ? toUser(rows[0]) : null;
  }
}
