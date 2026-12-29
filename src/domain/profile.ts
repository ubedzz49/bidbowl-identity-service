import { TEAM_EMBLEMS, validateTeamName } from '@bidbowl/engine';
import { DomainError } from './errors.js';

/** Returns an integer in [0, max). */
export type RandomInt = (max: number) => number;

export const ADJECTIVES = ['Swift', 'Lucky', 'Bold', 'Brave', 'Clever', 'Sunny', 'Mighty', 'Calm', 'Quick', 'Keen'] as const;
export const NOUNS = ['Umpire', 'Opener', 'Keeper', 'Bowler', 'Batter', 'Spinner', 'Captain', 'Fielder', 'Skipper', 'Finisher'] as const;

const pick = <T>(items: readonly T[], random: RandomInt): T => items[random(items.length)] as T;

export function randomName(random: RandomInt): string {
  return `${pick(ADJECTIVES, random)} ${pick(NOUNS, random)} ${10 + random(90)}`;
}

export const randomAvatar = (random: RandomInt): string => pick<string>(TEAM_EMBLEMS, random);

export function requireName(raw: string): string {
  const result = validateTeamName(raw);
  if (!result.ok) throw new DomainError('INVALID_NAME', result.reason);
  return result.name;
}

export function nameOrRandom(raw: string | undefined, random: RandomInt): string {
  if (raw !== undefined) {
    const result = validateTeamName(raw);
    if (result.ok) return result.name;
  }
  return randomName(random);
}

export function requireAvatar(raw: string): string {
  if (!(TEAM_EMBLEMS as readonly string[]).includes(raw)) {
    throw new DomainError('INVALID_AVATAR', 'Pick one of the team emblems.');
  }
  return raw;
}
