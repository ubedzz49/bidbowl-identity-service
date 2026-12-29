import type { User, UserKind } from '../domain/user.js';

export interface SecretDigest {
  hash: string;
  salt: string;
}

export interface NewUser {
  id: string;
  name: string;
  avatar: string;
}

export interface ProfileChanges {
  name?: string;
  avatar?: string;
}

export interface UserRepository {
  findById(id: string): Promise<User | null>;
  findGuest(deviceId: string): Promise<{ user: User; secret: SecretDigest } | null>;
  findByCrazyGamesId(crazyGamesId: string): Promise<User | null>;
  /** null when the device is already taken, including by a request racing this one */
  insertGuest(user: NewUser, deviceId: string, secret: SecretDigest): Promise<User | null>;
  insertCrazyGames(user: NewUser, crazyGamesId: string): Promise<User | null>;
  update(id: string, changes: ProfileChanges): Promise<User | null>;
}

export interface SecretHasher {
  hash(secret: string): SecretDigest;
  matches(secret: string, digest: SecretDigest): boolean;
}

export interface TokenIssuer {
  issue(claims: { sub: string; name: string; kind: UserKind }): Promise<{ token: string; expiresAt: number }>;
}

export interface CrazyGamesIdentity {
  userId: string;
  username?: string;
}

export interface Verifier {
  /** throws DomainError INVALID_TOKEN or UPSTREAM_UNAVAILABLE */
  verify(token: string): Promise<CrazyGamesIdentity>;
}

export interface IdGenerator {
  next(): string;
}
