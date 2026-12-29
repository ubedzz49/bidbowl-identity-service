import { toUserView, type User, type UserView } from '../domain/user.js';
import type { TokenIssuer } from './ports.js';

export interface Session {
  token: string;
  expiresAt: number;
  user: UserView;
}

export async function openSession(tokens: TokenIssuer, user: User): Promise<Session> {
  const { token, expiresAt } = await tokens.issue({ sub: user.id, name: user.name, kind: user.kind });
  return { token, expiresAt, user: toUserView(user) };
}
