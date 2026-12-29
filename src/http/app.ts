import { randomUUID } from 'node:crypto';
import Fastify, { LogController, type FastifyBaseLogger, type FastifyRequest } from 'fastify';
import type { CrazyGamesLogin } from '../application/crazyGamesLogin.js';
import type { GuestCredentials, GuestLogin } from '../application/guestLogin.js';
import type { ProfileChanges } from '../application/ports.js';
import type { Profile } from '../application/profile.js';
import { DomainError } from '../domain/errors.js';
import { errorBody, errorHandler } from './errors.js';
import { crazyGamesSchema, getMeSchema, guestSchema, healthSchema, patchMeSchema } from './schemas.js';

export interface AppDeps {
  guestLogin: GuestLogin;
  crazyGamesLogin: CrazyGamesLogin;
  profile: Profile;
  ready: () => Promise<void>;
  logger?: FastifyBaseLogger;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CORRELATION_ID = /^[\w.:-]{1,100}$/;

/** the gateway is the only caller that can reach us, and it sets this from a verified token */
function callerId(req: FastifyRequest): string {
  const id = req.headers['x-user-id'];
  if (typeof id !== 'string' || !UUID.test(id)) throw new DomainError('UNAUTHORIZED', 'Sign in first.');
  return id;
}

export function buildApp({ guestLogin, crazyGamesLogin, profile, ready, logger }: AppDeps) {
  const app = Fastify({
    ...(logger ? { loggerInstance: logger } : { logger: false }),
    requestIdHeader: false,
    logController: new LogController({ requestIdLogLabel: 'correlationId' }),
    genReqId: (req) => {
      const given = req.headers['x-correlation-id'];
      return typeof given === 'string' && CORRELATION_ID.test(given) ? given : randomUUID();
    },
    bodyLimit: 16 * 1024,
    ajv: { customOptions: { removeAdditional: false, coerceTypes: false } },
  });

  app.addHook('onRequest', async (req, reply) => {
    reply.header('x-correlation-id', req.id);
  });
  app.setErrorHandler(errorHandler);
  app.setNotFoundHandler((_req, reply) => reply.status(404).send(errorBody('NOT_FOUND', 'No such route.')));

  app.get('/healthz', { schema: healthSchema, logLevel: 'warn' }, async () => ({ status: 'ok' }));
  app.get('/readyz', { schema: healthSchema, logLevel: 'warn' }, async (req, reply) => {
    try {
      await ready();
      return { status: 'ok' };
    } catch (err) {
      req.log.warn({ err }, 'not ready');
      return reply.status(503).send({ status: 'unavailable' });
    }
  });

  app.post<{ Body: GuestCredentials }>('/identity/guest', { schema: guestSchema }, (req) => guestLogin.execute(req.body));
  app.post<{ Body: { token: string } }>('/identity/crazygames', { schema: crazyGamesSchema }, (req) =>
    crazyGamesLogin.execute(req.body.token),
  );
  app.get('/identity/me', { schema: getMeSchema }, (req) => profile.get(callerId(req)));
  app.patch<{ Body: ProfileChanges }>('/identity/me', { schema: patchMeSchema }, (req) =>
    profile.update(callerId(req), req.body),
  );

  return app;
}
