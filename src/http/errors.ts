import type { FastifyError, FastifyReply, FastifyRequest } from 'fastify';
import { DomainError, type ErrorCode } from '../domain/errors.js';

const STATUS: Record<ErrorCode, number> = {
  INVALID_CREDENTIALS: 401,
  INVALID_TOKEN: 401,
  INVALID_NAME: 400,
  INVALID_AVATAR: 400,
  UNAUTHORIZED: 401,
  USER_NOT_FOUND: 404,
  UPSTREAM_UNAVAILABLE: 503,
};

export const errorBody = (code: string, message: string) => ({ error: { code, message } });

export function errorHandler(err: FastifyError | DomainError, req: FastifyRequest, reply: FastifyReply) {
  if (err instanceof DomainError) {
    const status = STATUS[err.code];
    if (status >= 500) req.log.error({ err }, err.message);
    return reply.status(status).send(errorBody(err.code, err.message));
  }
  if (err.validation) return reply.status(400).send(errorBody('VALIDATION_ERROR', err.message));
  const status = err.statusCode ?? 500;
  if (status < 500) return reply.status(status).send(errorBody('BAD_REQUEST', err.message));
  req.log.error({ err }, 'request failed');
  return reply.status(500).send(errorBody('INTERNAL', 'Something went wrong, please try again.'));
}
