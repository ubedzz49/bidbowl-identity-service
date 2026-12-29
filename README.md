# bidbowl-identity-service

Accounts for Bid & Bowl: guest and CrazyGames sign in, session tokens and the player profile.
Node 22, Fastify 5, Postgres (schema `identity`). The contract shared by all repos is `docs/CONTRACT.md` in bidbowl-docs.

## Endpoints

| Method | Path | Auth |
|---|---|---|
| POST | `/identity/guest` `{ name?, deviceId, deviceSecret }` | public |
| POST | `/identity/crazygames` `{ token }` | public |
| GET, PATCH | `/identity/me` `{ name?, avatar? }` | `x-user-id` from the gateway |
| GET | `/healthz`, `/readyz` | none |

Sign in returns `{ token, expiresAt, user }`. `expiresAt` and `user.createdAt` are epoch milliseconds.
The token is HS256 with `sub`, `name`, `kind` and `exp`, valid for 7 days. It keeps the old name after a rename until the next sign in.

The service trusts `x-user-id`, so only the gateway may be able to reach it.

## Layout

`src/domain` rules, `src/application` use cases and ports, `src/infra` Postgres, JWT, CrazyGames key,
`src/http` routes and schemas. `src/index.ts` wires them.

## Run

The engine must sit next to this folder as `../engine`, built (`npm ci && npm run build` there).

```sh
npm ci
DB_HOST=localhost DB_NAME=bidbowl DB_USER=identity DB_PASSWORD=... JWT_SECRET=... npm run dev
```

| Env | Default |
|---|---|
| `PORT` | 4000 |
| `LOG_LEVEL` | info |
| `DB_HOST`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `JWT_SECRET` | required |
| `DB_PORT` | 5432 |
| `DB_SCHEMA` | identity |
| `CRAZYGAMES_GAME_ID` | unset, any game id is accepted |

Migrations run on start under an advisory lock.

## Test

```sh
npm run typecheck && npm test && npm run build
TEST_DATABASE_URL=postgres://user:pass@localhost:5432/db npm test   # adds the Postgres tests
docker build --build-context engine=../engine .
```

The integration tests create a temporary schema and drop it afterwards. Without the variable they are skipped with a warning.
