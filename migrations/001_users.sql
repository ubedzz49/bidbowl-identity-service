CREATE TABLE users (
  id            uuid PRIMARY KEY,
  kind          text NOT NULL CHECK (kind IN ('guest', 'crazygames')),
  name          text NOT NULL,
  avatar        text NOT NULL,
  device_id     uuid UNIQUE,
  secret_hash   text,
  secret_salt   text,
  crazygames_id text UNIQUE,
  created_at    timestamptz NOT NULL DEFAULT now(),
  CHECK (kind <> 'guest' OR (device_id IS NOT NULL AND secret_hash IS NOT NULL AND secret_salt IS NOT NULL)),
  CHECK (kind <> 'crazygames' OR crazygames_id IS NOT NULL)
);
