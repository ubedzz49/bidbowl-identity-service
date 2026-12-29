import { generateKeyPairSync, type KeyObject } from 'node:crypto';
import { jwtVerify, SignJWT } from 'jose';
import { beforeAll, describe, expect, it } from 'vitest';
import { CrazyGamesVerifier } from '../../src/infra/crazyGamesVerifier.js';
import { JwtTokenIssuer } from '../../src/infra/jwtTokenIssuer.js';

describe('session token', () => {
  it('is HS256 with sub, name, kind and a 7 day expiry', async () => {
    const now = Date.now();
    const { token, expiresAt } = await new JwtTokenIssuer('s'.repeat(32), () => now).issue({
      sub: 'u1',
      name: 'Night Owls',
      kind: 'guest',
    });
    const { payload, protectedHeader } = await jwtVerify(token, new TextEncoder().encode('s'.repeat(32)));
    expect(protectedHeader.alg).toBe('HS256');
    expect(payload).toMatchObject({ sub: 'u1', name: 'Night Owls', kind: 'guest' });
    expect(payload.exp! - payload.iat!).toBe(7 * 86_400);
    expect(expiresAt).toBe(payload.exp! * 1000);
  });
});

describe('CrazyGames verifier', () => {
  let first: { publicKey: KeyObject; privateKey: KeyObject };
  let second: typeof first;
  beforeAll(() => {
    first = generateKeyPairSync('rsa', { modulusLength: 2048 });
    second = generateKeyPairSync('rsa', { modulusLength: 2048 });
  });

  const start = Date.now();
  const harness = (gameId = 'g1') => {
    const state = { key: first.publicKey, format: 'pkcs1' as 'pkcs1' | 'spki', fetches: 0, now: start, down: false };
    const fetcher = (async () => {
      state.fetches++;
      if (state.down) throw new Error('offline');
      return Response.json({ publicKey: state.key.export({ type: state.format, format: 'pem' }) });
    }) as typeof fetch;
    return { state, verifier: new CrazyGamesVerifier({ gameId, fetch: fetcher, now: () => state.now }) };
  };

  const sign = (key: KeyObject, claims: Record<string, unknown> = {}, expires = '2d') =>
    new SignJWT({ userId: 'cg-1', username: 'PitchHero', gameId: 'g1', ...claims })
      .setProtectedHeader({ alg: 'RS256' })
      .setExpirationTime(expires)
      .sign(key);

  it('accepts a good token and caches the key for an hour', async () => {
    const { verifier, state } = harness('g1');
    const token = await sign(first.privateKey);
    expect(await verifier.verify(token)).toEqual({ userId: 'cg-1', username: 'PitchHero' });
    await verifier.verify(token);
    expect(state.fetches).toBe(1);
    state.now += 60 * 60 * 1000 + 1;
    await verifier.verify(token);
    expect(state.fetches).toBe(2);
  });

  it('also reads a key in SPKI form', async () => {
    const { verifier, state } = harness();
    state.format = 'spki';
    await expect(verifier.verify(await sign(first.privateKey))).resolves.toMatchObject({ userId: 'cg-1' });
  });

  it('refuses every token until this game has an id', async () => {
    const verifier = new CrazyGamesVerifier({ fetch: async () => new Response('{}') });
    await expect(verifier.verify(await sign(first.privateKey))).rejects.toMatchObject({ code: 'INVALID_TOKEN' });
  });

  it('refetches once when the key was rotated', async () => {
    const { verifier, state } = harness();
    await verifier.verify(await sign(first.privateKey));
    state.key = second.publicKey;
    await expect(verifier.verify(await sign(second.privateKey))).resolves.toMatchObject({ userId: 'cg-1' });
    expect(state.fetches).toBe(2);
  });

  it('refetches at most once a minute for bad signatures', async () => {
    const { verifier, state } = harness();
    const forged = await sign(second.privateKey);
    for (let i = 0; i < 4; i++) await expect(verifier.verify(forged)).rejects.toMatchObject({ code: 'INVALID_TOKEN' });
    expect(state.fetches).toBe(2);
    state.now += 60_001;
    await expect(verifier.verify(forged)).rejects.toMatchObject({ code: 'INVALID_TOKEN' });
    expect(state.fetches).toBe(3);
  });

  it('rejects other algorithms, expired tokens, another game and a missing user', async () => {
    const { verifier, state } = harness('g1');
    const hs = await new SignJWT({ userId: 'cg-1', gameId: 'g1' })
      .setProtectedHeader({ alg: 'HS256' })
      .setExpirationTime('1h')
      .sign(new TextEncoder().encode('s'.repeat(32)));
    for (const token of [
      hs,
      await sign(first.privateKey, {}, '-1h'),
      await sign(first.privateKey, { gameId: 'other' }),
      await sign(first.privateKey, { userId: undefined }),
      'garbage',
    ]) {
      await expect(verifier.verify(token)).rejects.toMatchObject({ code: 'INVALID_TOKEN' });
    }
    expect(state.fetches).toBe(1);
  });

  it('keeps using the old key while the key endpoint is down, and says so when it has none', async () => {
    const { verifier, state } = harness();
    const token = await sign(first.privateKey);
    state.down = true;
    await expect(verifier.verify(token)).rejects.toMatchObject({ code: 'UPSTREAM_UNAVAILABLE' });
    state.down = false;
    await verifier.verify(token);
    state.down = true;
    state.now += 2 * 60 * 60 * 1000;
    await expect(verifier.verify(token)).resolves.toMatchObject({ userId: 'cg-1' });
  });
});
