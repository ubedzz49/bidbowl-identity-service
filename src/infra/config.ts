export interface Config {
  port: number;
  logLevel: string;
  db: { host: string; port: number; database: string; user: string; password: string; schema: string };
  jwtSecret: string;
  crazyGamesGameId?: string;
}

const PLAIN_IDENTIFIER = /^[a-z_][a-z0-9_]*$/;

export function loadConfig(env: NodeJS.ProcessEnv): Config {
  const required = (key: string): string => {
    const value = env[key];
    if (!value) throw new Error(`${key} is not set`);
    return value;
  };
  const schema = env.DB_SCHEMA || 'identity';
  if (!PLAIN_IDENTIFIER.test(schema)) throw new Error('DB_SCHEMA must be a plain lower case identifier');
  return {
    port: Number(env.PORT || 4000),
    logLevel: env.LOG_LEVEL || 'info',
    db: {
      host: required('DB_HOST'),
      port: Number(env.DB_PORT || 5432),
      database: required('DB_NAME'),
      user: required('DB_USER'),
      password: required('DB_PASSWORD'),
      schema,
    },
    jwtSecret: required('JWT_SECRET'),
    crazyGamesGameId: env.CRAZYGAMES_GAME_ID || undefined,
  };
}
