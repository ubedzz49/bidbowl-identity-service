import type { NewUser, ProfileChanges, SecretDigest, TokenIssuer, UserRepository } from '../src/application/ports.js';
import type { User, UserKind } from '../src/domain/user.js';

interface Stored extends User {
  deviceId?: string;
  secret?: SecretDigest;
  crazyGamesId?: string;
}

export class InMemoryUsers implements UserRepository {
  readonly rows: Stored[] = [];

  async findById(id: string) {
    return this.rows.find((u) => u.id === id) ?? null;
  }

  async findGuest(deviceId: string) {
    const user = this.rows.find((u) => u.deviceId === deviceId);
    return user?.secret ? { user, secret: user.secret } : null;
  }

  async findByCrazyGamesId(id: string) {
    return this.rows.find((u) => u.crazyGamesId === id) ?? null;
  }

  async insertGuest(user: NewUser, deviceId: string, secret: SecretDigest) {
    if (this.rows.some((u) => u.deviceId === deviceId)) return null;
    return this.add({ ...user, kind: 'guest', deviceId, secret });
  }

  async insertCrazyGames(user: NewUser, crazyGamesId: string) {
    if (this.rows.some((u) => u.crazyGamesId === crazyGamesId)) return null;
    return this.add({ ...user, kind: 'crazygames', crazyGamesId });
  }

  async update(id: string, changes: ProfileChanges) {
    const user = this.rows.find((u) => u.id === id);
    if (!user) return null;
    Object.assign(user, changes);
    return user;
  }

  private add(user: Omit<Stored, 'createdAt'> & { kind: UserKind }): User {
    const stored = { ...user, createdAt: new Date(1_000) };
    this.rows.push(stored);
    return stored;
  }
}

export const fakeTokens: TokenIssuer = {
  issue: async ({ sub }) => ({ token: `token-${sub}`, expiresAt: 1234 }),
};

export function sequentialIds() {
  let n = 0;
  return { next: () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}` };
}

export const DEVICE = '11111111-1111-4111-8111-111111111111';
export const SECRET = 'a'.repeat(40);
