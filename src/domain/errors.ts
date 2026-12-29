export type ErrorCode =
  | 'INVALID_CREDENTIALS'
  | 'INVALID_TOKEN'
  | 'INVALID_NAME'
  | 'INVALID_AVATAR'
  | 'UNAUTHORIZED'
  | 'USER_NOT_FOUND'
  | 'UPSTREAM_UNAVAILABLE';

export class DomainError extends Error {
  constructor(
    readonly code: ErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'DomainError';
  }
}
