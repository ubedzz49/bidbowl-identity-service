import { TEAM_EMBLEMS, validateTeamName } from '@bidbowl/engine';
import { describe, expect, it } from 'vitest';
import { CrazyGamesLogin } from '../../src/application/crazyGamesLogin.js';
import { GuestLogin } from '../../src/application/guestLogin.js';
import { Profile } from '../../src/application/profile.js';
import { ADJECTIVES, NOUNS } from '../../src/domain/profile.js';
import { HmacSecretHasher } from '../../src/infra/hmacSecretHasher.js';
import { DEVICE, fakeTokens, InMemoryUsers, SECRET, sequentialIds } from '../fakes.js';

const setup = (username?: string) => {
  const users = new InMemoryUsers();
  const ids = sequentialIds();
  const random = () => 0;
  return {
    users,
    guest: new GuestLogin(users, new HmacSecretHasher(), fakeTokens, ids, random),
    crazy: new CrazyGamesLogin(users, { verify: async () => ({ userId: 'cg-1', username }) }, fakeTokens, ids, random),
    profile: new Profile(users),
  };
};

describe('guest login', () => {
  it('returns the same user for the same device and secret', async () => {
    const { guest, users } = setup();
    const first = await guest.execute({ deviceId: DEVICE, deviceSecret: SECRET, name: 'Night Owls' });
    const again = await guest.execute({ deviceId: DEVICE.toUpperCase(), deviceSecret: SECRET, name: 'Other Name' });
    expect(again.user).toEqual(first.user);
    expect(first.user.name).toBe('Night Owls');
    expect(users.rows).toHaveLength(1);
  });

  it('rejects a wrong secret', async () => {
    const { guest } = setup();
    await guest.execute({ deviceId: DEVICE, deviceSecret: SECRET });
    await expect(guest.execute({ deviceId: DEVICE, deviceSecret: 'b'.repeat(40) })).rejects.toMatchObject({
      code: 'INVALID_CREDENTIALS',
    });
  });

  it('never stores the secret itself', async () => {
    const { guest, users } = setup();
    await guest.execute({ deviceId: DEVICE, deviceSecret: SECRET });
    expect(JSON.stringify(users.rows)).not.toContain(SECRET);
  });

  it('gives a friendly name and an engine emblem when no name is given', async () => {
    const { user } = await setup().guest.execute({ deviceId: DEVICE, deviceSecret: SECRET });
    expect(user.name).toBe('Swift Umpire 10');
    expect(TEAM_EMBLEMS).toContain(user.avatar);
  });

  it('rejects a name the engine does not accept', async () => {
    await expect(setup().guest.execute({ deviceId: DEVICE, deviceSecret: SECRET, name: 'x' })).rejects.toMatchObject({
      code: 'INVALID_NAME',
    });
  });

  it('keeps one account when two first logins race', async () => {
    const { guest, users } = setup();
    const credentials = { deviceId: DEVICE, deviceSecret: SECRET };
    const [a, b] = await Promise.all([guest.execute(credentials), guest.execute(credentials)]);
    expect(a.user.id).toBe(b.user.id);
    expect(users.rows).toHaveLength(1);
  });

  it('can only produce random names that pass validation', () => {
    for (const adjective of ADJECTIVES) {
      for (const noun of NOUNS) {
        expect(validateTeamName(`${adjective} ${noun} 99`).ok, `${adjective} ${noun}`).toBe(true);
      }
    }
  });
});

describe('crazygames login', () => {
  it('uses the platform username and keeps one account per platform user', async () => {
    const { crazy, users } = setup('PitchHero');
    const first = await crazy.execute('t');
    expect((await crazy.execute('t')).user.id).toBe(first.user.id);
    expect(first.user).toMatchObject({ name: 'PitchHero', kind: 'crazygames' });
    expect(users.rows).toHaveLength(1);
  });

  it('falls back to a random name when the username is not usable', async () => {
    const { user } = await setup('x').crazy.execute('t');
    expect(user.name).toBe('Swift Umpire 10');
  });
});

describe('profile', () => {
  it('changes name and avatar', async () => {
    const { guest, profile } = setup();
    const { user } = await guest.execute({ deviceId: DEVICE, deviceSecret: SECRET });
    const avatar = TEAM_EMBLEMS[TEAM_EMBLEMS.length - 1]!;
    expect(await profile.update(user.id, { name: 'Night Owls', avatar })).toMatchObject({ name: 'Night Owls', avatar });
  });

  it('refuses an unknown avatar and a bad name', async () => {
    const { profile } = setup();
    await expect(profile.update('any', { avatar: 'nope' })).rejects.toMatchObject({ code: 'INVALID_AVATAR' });
    await expect(profile.update('any', { name: 'x' })).rejects.toMatchObject({ code: 'INVALID_NAME' });
  });

  it('reports a missing account', async () => {
    await expect(setup().profile.get('gone')).rejects.toMatchObject({ code: 'USER_NOT_FOUND' });
  });
});
