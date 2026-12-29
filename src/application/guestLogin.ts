import { DomainError } from '../domain/errors.js';
import { randomAvatar, randomName, requireName, type RandomInt } from '../domain/profile.js';
import type { IdGenerator, SecretHasher, TokenIssuer, UserRepository } from './ports.js';
import { openSession, type Session } from './session.js';

export interface GuestCredentials {
  name?: string;
  deviceId: string;
  deviceSecret: string;
}

export class GuestLogin {
  constructor(
    private readonly users: UserRepository,
    private readonly hasher: SecretHasher,
    private readonly tokens: TokenIssuer,
    private readonly ids: IdGenerator,
    private readonly random: RandomInt,
  ) {}

  async execute({ name, deviceId, deviceSecret }: GuestCredentials): Promise<Session> {
    const device = deviceId.toLowerCase();
    let existing = await this.users.findGuest(device);
    if (!existing) {
      const chosen = name?.trim() ? requireName(name) : randomName(this.random);
      const created = await this.users.insertGuest(
        { id: this.ids.next(), name: chosen, avatar: randomAvatar(this.random) },
        device,
        this.hasher.hash(deviceSecret),
      );
      if (created) return openSession(this.tokens, created);
      existing = await this.users.findGuest(device);
    }
    if (!existing || !this.hasher.matches(deviceSecret, existing.secret)) {
      throw new DomainError('INVALID_CREDENTIALS', 'This device could not be signed in.');
    }
    return openSession(this.tokens, existing.user);
  }
}
