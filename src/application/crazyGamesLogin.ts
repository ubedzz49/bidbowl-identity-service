import { nameOrRandom, randomAvatar, type RandomInt } from '../domain/profile.js';
import type { IdGenerator, TokenIssuer, UserRepository, Verifier } from './ports.js';
import { openSession, type Session } from './session.js';

export class CrazyGamesLogin {
  constructor(
    private readonly users: UserRepository,
    private readonly verifier: Verifier,
    private readonly tokens: TokenIssuer,
    private readonly ids: IdGenerator,
    private readonly random: RandomInt,
  ) {}

  async execute(platformToken: string): Promise<Session> {
    const identity = await this.verifier.verify(platformToken);
    let user = await this.users.findByCrazyGamesId(identity.userId);
    user ??= await this.users.insertCrazyGames(
      { id: this.ids.next(), name: nameOrRandom(identity.username, this.random), avatar: randomAvatar(this.random) },
      identity.userId,
    );
    user ??= await this.users.findByCrazyGamesId(identity.userId);
    if (!user) throw new Error('crazygames account neither inserted nor found');
    return openSession(this.tokens, user);
  }
}
