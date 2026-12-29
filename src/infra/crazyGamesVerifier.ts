import { createPublicKey, type KeyObject } from 'node:crypto';
import { decodeProtectedHeader, errors, jwtVerify, type JWTPayload } from 'jose';
import type { CrazyGamesIdentity, Verifier } from '../application/ports.js';
import { DomainError } from '../domain/errors.js';

export const CRAZYGAMES_KEY_URL = 'https://sdk.crazygames.com/publicKey.json';

const CACHE_MS = 60 * 60 * 1000;
const RETRY_MS = 60 * 1000;

export interface CrazyGamesOptions {
  gameId?: string;
  keyUrl?: string;
  fetch?: typeof fetch;
  now?: () => number;
}

export class CrazyGamesVerifier implements Verifier {
  private cached: { key: KeyObject; expiresAt: number } | null = null;
  private inFlight: Promise<KeyObject> | null = null;
  private lastSignatureRefetch = -Infinity;

  constructor(private readonly options: CrazyGamesOptions = {}) {}

  async verify(token: string): Promise<CrazyGamesIdentity> {
    // without our own id, a token issued for any other game on the portal would pass
    if (!this.options.gameId) throw invalid();
    const payload = await this.payload(token);
    const { userId, username, gameId } = payload;
    if (typeof userId !== 'string' || userId === '') throw invalid();
    if (gameId !== this.options.gameId) throw invalid();
    return { userId, username: typeof username === 'string' ? username : undefined };
  }

  private async payload(token: string): Promise<JWTPayload> {
    // junk never costs a key download
    if (!isRs256(token)) throw invalid();
    const key = await this.currentKey();
    try {
      return await this.check(token, key);
    } catch (err) {
      // the platform may have rotated its key; the limit stops forged tokens from hammering it
      const now = this.now();
      if (!(err instanceof errors.JWSSignatureVerificationFailed) || now - this.lastSignatureRefetch < RETRY_MS) {
        throw invalid();
      }
      this.lastSignatureRefetch = now;
      const fresh = await this.refresh();
      return this.check(token, fresh).catch(() => {
        throw invalid();
      });
    }
  }

  private async check(token: string, key: KeyObject): Promise<JWTPayload> {
    const { payload } = await jwtVerify(token, key, {
      algorithms: ['RS256'],
      requiredClaims: ['exp'],
      currentDate: new Date(this.now()),
    });
    return payload;
  }

  private async currentKey(): Promise<KeyObject> {
    const cached = this.cached;
    if (cached && this.now() < cached.expiresAt) return cached.key;
    try {
      return await this.refresh();
    } catch (err) {
      if (!cached) throw err;
      cached.expiresAt = this.now() + RETRY_MS;
      return cached.key;
    }
  }

  private refresh(): Promise<KeyObject> {
    this.inFlight ??= this.download().finally(() => {
      this.inFlight = null;
    });
    return this.inFlight;
  }

  private async download(): Promise<KeyObject> {
    try {
      const doFetch = this.options.fetch ?? fetch;
      const res = await doFetch(this.options.keyUrl ?? CRAZYGAMES_KEY_URL, { signal: AbortSignal.timeout(5_000) });
      if (!res.ok) throw new Error(`key endpoint answered ${res.status}`);
      const body = (await res.json()) as { publicKey?: unknown };
      if (typeof body.publicKey !== 'string') throw new Error('key endpoint sent no publicKey');
      // the live endpoint sends PKCS#1 ("RSA PUBLIC KEY"), which createPublicKey reads as well as SPKI
      const key = createPublicKey(body.publicKey);
      if (key.asymmetricKeyType !== 'rsa') throw new Error('publicKey is not an RSA key');
      this.cached = { key, expiresAt: this.now() + CACHE_MS };
      return key;
    } catch (cause) {
      const error = new DomainError('UPSTREAM_UNAVAILABLE', 'CrazyGames sign in is unavailable, try again shortly.');
      error.cause = cause;
      throw error;
    }
  }

  private now(): number {
    return (this.options.now ?? Date.now)();
  }
}

function isRs256(token: string): boolean {
  try {
    return decodeProtectedHeader(token).alg === 'RS256';
  } catch {
    return false;
  }
}

const invalid = () => new DomainError('INVALID_TOKEN', 'Your CrazyGames sign in could not be verified.');
