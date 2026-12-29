import { SignJWT } from 'jose';
import type { TokenIssuer } from '../application/ports.js';
import type { UserKind } from '../domain/user.js';

const LIFETIME_SECONDS = 7 * 24 * 60 * 60;

export class JwtTokenIssuer implements TokenIssuer {
  private readonly key: Uint8Array;

  constructor(
    secret: string,
    private readonly now: () => number = Date.now,
  ) {
    this.key = new TextEncoder().encode(secret);
  }

  async issue({ sub, name, kind }: { sub: string; name: string; kind: UserKind }) {
    const issuedAt = Math.floor(this.now() / 1000);
    const expires = issuedAt + LIFETIME_SECONDS;
    const token = await new SignJWT({ name, kind })
      .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
      .setSubject(sub)
      .setIssuedAt(issuedAt)
      .setExpirationTime(expires)
      .sign(this.key);
    return { token, expiresAt: expires * 1000 };
  }
}
