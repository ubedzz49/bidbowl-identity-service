import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import type { SecretDigest, SecretHasher } from '../application/ports.js';

// device secrets are long random strings, so a slow password hash would only make this public
// endpoint cheaper to overload
const digest = (secret: string, salt: string): Buffer => createHmac('sha256', salt).update(secret).digest();

export class HmacSecretHasher implements SecretHasher {
  hash(secret: string): SecretDigest {
    const salt = randomBytes(16).toString('hex');
    return { salt, hash: digest(secret, salt).toString('hex') };
  }

  matches(secret: string, { hash, salt }: SecretDigest): boolean {
    const expected = Buffer.from(hash, 'hex');
    const actual = digest(secret, salt);
    return expected.length === actual.length && timingSafeEqual(expected, actual);
  }
}
