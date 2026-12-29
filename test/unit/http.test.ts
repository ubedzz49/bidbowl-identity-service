import { describe, expect, it } from 'vitest';
import { CrazyGamesLogin } from '../../src/application/crazyGamesLogin.js';
import { GuestLogin } from '../../src/application/guestLogin.js';
import { Profile } from '../../src/application/profile.js';
import { DomainError } from '../../src/domain/errors.js';
import { buildApp } from '../../src/http/app.js';
import { HmacSecretHasher } from '../../src/infra/hmacSecretHasher.js';
import { DEVICE, fakeTokens, InMemoryUsers, SECRET, sequentialIds } from '../fakes.js';

const app = (ready = async () => {}) => {
  const users = new InMemoryUsers();
  const ids = sequentialIds();
  const verifier = {
    verify: async (token: string) => {
      if (token !== 'good') throw new DomainError('INVALID_TOKEN', 'no');
      return { userId: 'cg-1', username: 'PitchHero' };
    },
  };
  return buildApp({
    guestLogin: new GuestLogin(users, new HmacSecretHasher(), fakeTokens, ids, () => 0),
    crazyGamesLogin: new CrazyGamesLogin(users, verifier, fakeTokens, ids, () => 0),
    profile: new Profile(users),
    ready,
  });
};

const guestBody = { deviceId: DEVICE, deviceSecret: SECRET };

describe('http', () => {
  it('signs a guest in and serves and updates their profile', async () => {
    const server = app();
    const login = await server.inject({ method: 'POST', url: '/identity/guest', payload: guestBody });
    expect(login.statusCode).toBe(200);
    const { user, token, expiresAt } = login.json();
    expect(token).toBe(`token-${user.id}`);
    expect(expiresAt).toBe(1234);

    const headers = { 'x-user-id': user.id };
    expect((await server.inject({ url: '/identity/me', headers })).json()).toEqual(user);
    const patched = await server.inject({ method: 'PATCH', url: '/identity/me', headers, payload: { name: 'Night Owls' } });
    expect(patched.json().name).toBe('Night Owls');
  });

  it('exchanges a CrazyGames token', async () => {
    const server = app();
    const ok = await server.inject({ method: 'POST', url: '/identity/crazygames', payload: { token: 'good' } });
    expect(ok.json().user.kind).toBe('crazygames');
    const bad = await server.inject({ method: 'POST', url: '/identity/crazygames', payload: { token: 'bad' } });
    expect(bad.statusCode).toBe(401);
    expect(bad.json()).toEqual({ error: { code: 'INVALID_TOKEN', message: 'no' } });
  });

  it.each([
    ['short secret', { deviceId: DEVICE, deviceSecret: 'short' }],
    ['not a uuid', { deviceId: 'abc', deviceSecret: SECRET }],
    ['extra field', { ...guestBody, kind: 'crazygames' }],
    ['number as name', { ...guestBody, name: 42 }],
  ])('rejects %s', async (_label, payload) => {
    const res = await app().inject({ method: 'POST', url: '/identity/guest', payload });
    expect(res.statusCode).toBe(400);
    expect(res.json().error.code).toBe('VALIDATION_ERROR');
  });

  it('answers 401 without a caller and 400 to an empty patch', async () => {
    const server = app();
    expect((await server.inject({ url: '/identity/me' })).json().error.code).toBe('UNAUTHORIZED');
    const empty = await server.inject({ method: 'PATCH', url: '/identity/me', payload: {} });
    expect(empty.statusCode).toBe(400);
  });

  it('uses the error shape for unknown routes and broken JSON', async () => {
    const server = app();
    expect((await server.inject({ url: '/nope' })).json().error.code).toBe('NOT_FOUND');
    const broken = await server.inject({
      method: 'POST',
      url: '/identity/guest',
      headers: { 'content-type': 'application/json' },
      payload: '{',
    });
    expect(broken.statusCode).toBe(400);
    expect(broken.json().error.code).toBe('BAD_REQUEST');
  });

  it('echoes the correlation id and reports health and readiness', async () => {
    const server = app(async () => {
      throw new Error('db down');
    });
    const health = await server.inject({ url: '/healthz', headers: { 'x-correlation-id': 'abc-123' } });
    expect(health.statusCode).toBe(200);
    expect(health.headers['x-correlation-id']).toBe('abc-123');
    expect((await server.inject({ url: '/readyz' })).statusCode).toBe(503);
  });
});
