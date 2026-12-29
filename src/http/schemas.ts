const user = {
  type: 'object',
  required: ['id', 'name', 'avatar', 'kind', 'createdAt'],
  properties: {
    id: { type: 'string' },
    name: { type: 'string' },
    avatar: { type: 'string' },
    kind: { type: 'string' },
    createdAt: { type: 'number' },
  },
} as const;

const session = {
  type: 'object',
  required: ['token', 'expiresAt', 'user'],
  properties: { token: { type: 'string' }, expiresAt: { type: 'number' }, user },
} as const;

const status = { type: 'object', properties: { status: { type: 'string' } } } as const;

export const healthSchema = { response: { 200: status, 503: status } };

export const guestSchema = {
  body: {
    type: 'object',
    additionalProperties: false,
    required: ['deviceId', 'deviceSecret'],
    properties: {
      name: { type: 'string', maxLength: 64 },
      deviceId: { type: 'string', format: 'uuid' },
      deviceSecret: { type: 'string', minLength: 32, maxLength: 256 },
    },
  },
  response: { 200: session },
};

export const crazyGamesSchema = {
  body: {
    type: 'object',
    additionalProperties: false,
    required: ['token'],
    properties: { token: { type: 'string', minLength: 1, maxLength: 4096 } },
  },
  response: { 200: session },
};

export const getMeSchema = { response: { 200: user } };

export const patchMeSchema = {
  body: {
    type: 'object',
    additionalProperties: false,
    minProperties: 1,
    properties: {
      name: { type: 'string', maxLength: 64 },
      avatar: { type: 'string', maxLength: 64 },
    },
  },
  response: { 200: user },
};
