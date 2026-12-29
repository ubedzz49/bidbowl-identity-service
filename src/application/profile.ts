import { DomainError } from '../domain/errors.js';
import { requireAvatar, requireName } from '../domain/profile.js';
import { toUserView, type User, type UserView } from '../domain/user.js';
import type { ProfileChanges, UserRepository } from './ports.js';

const found = (user: User | null): UserView => {
  if (!user) throw new DomainError('USER_NOT_FOUND', 'This account no longer exists.');
  return toUserView(user);
};

export class Profile {
  constructor(private readonly users: UserRepository) {}

  async get(userId: string): Promise<UserView> {
    return found(await this.users.findById(userId));
  }

  async update(userId: string, changes: ProfileChanges): Promise<UserView> {
    const clean: ProfileChanges = {};
    if (changes.name !== undefined) clean.name = requireName(changes.name);
    if (changes.avatar !== undefined) clean.avatar = requireAvatar(changes.avatar);
    return found(await this.users.update(userId, clean));
  }
}
