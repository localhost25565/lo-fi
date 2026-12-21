-- Players: an anonymous account with an in-game name only.
CREATE TABLE players (
  id uuid PRIMARY KEY,
  name text NOT NULL,
  friend_code text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Login tokens, one per device, stored hashed; the game keeps the token itself.
CREATE TABLE tokens (
  token_hash bytea PRIMARY KEY,
  player_id uuid NOT NULL REFERENCES players (id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX tokens_player ON tokens (player_id);

-- Short-lived codes to sign in on another device.
CREATE TABLE link_codes (
  code text PRIMARY KEY,
  player_id uuid NOT NULL REFERENCES players (id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL
);

-- Cloud saves: the latest save per player (gzipped, as the game stores it).
CREATE TABLE saves (
  player_id uuid PRIMARY KEY REFERENCES players (id) ON DELETE CASCADE,
  version integer NOT NULL CHECK (version > 0),
  trade_version integer NOT NULL DEFAULT 0,
  game_time double precision NOT NULL,
  data bytea NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Friend requests waiting for an answer.
CREATE TABLE friend_requests (
  from_id uuid NOT NULL REFERENCES players (id) ON DELETE CASCADE,
  to_id uuid NOT NULL REFERENCES players (id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (from_id, to_id),
  CHECK (from_id <> to_id)
);
CREATE INDEX friend_requests_to ON friend_requests (to_id);

-- Friends: one row each way, so a player's friends are one simple lookup.
CREATE TABLE friends (
  player_id uuid NOT NULL REFERENCES players (id) ON DELETE CASCADE,
  friend_id uuid NOT NULL REFERENCES players (id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (player_id, friend_id),
  CHECK (player_id <> friend_id)
);

CREATE TABLE blocks (
  player_id uuid NOT NULL REFERENCES players (id) ON DELETE CASCADE,
  blocked_id uuid NOT NULL REFERENCES players (id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (player_id, blocked_id),
  CHECK (player_id <> blocked_id)
);

-- Reports, for the admin page. The reported name is kept as it was then.
CREATE TABLE reports (
  id bigserial PRIMARY KEY,
  reporter_id uuid NOT NULL REFERENCES players (id) ON DELETE CASCADE,
  reported_id uuid NOT NULL REFERENCES players (id) ON DELETE CASCADE,
  reason text NOT NULL CHECK (reason IN ('name', 'pet-name', 'home', 'trade', 'other')),
  reported_name text NOT NULL,
  pet_name text,
  created_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz
);
CREATE INDEX reports_open ON reports (created_at) WHERE resolved_at IS NULL;

-- Trades: the player who offers ("from") gives something and may ask for
-- something back from "to". Coins on each side live here; items and pets in
-- their own tables. Each side's goods are received ("claimed") once.
CREATE TABLE trades (
  id uuid PRIMARY KEY,
  from_id uuid REFERENCES players (id) ON DELETE SET NULL,
  to_id uuid REFERENCES players (id) ON DELETE SET NULL,
  status text NOT NULL CHECK (status IN ('pending', 'done', 'declined', 'cancelled')),
  from_coins integer NOT NULL DEFAULT 0 CHECK (from_coins >= 0),
  to_coins integer NOT NULL DEFAULT 0 CHECK (to_coins >= 0),
  from_claimed boolean NOT NULL DEFAULT false,
  to_claimed boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  settled_at timestamptz
);
CREATE INDEX trades_from ON trades (from_id, status);
CREATE INDEX trades_to ON trades (to_id, status);

-- Items on one side of a trade (by the game's inventory id).
CREATE TABLE trade_items (
  trade_id uuid NOT NULL REFERENCES trades (id) ON DELETE CASCADE,
  side text NOT NULL CHECK (side IN ('from', 'to')),
  item_id text NOT NULL,
  count integer NOT NULL CHECK (count > 0),
  PRIMARY KEY (trade_id, side, item_id)
);

-- Pets in a trade. Each row is one pet held by the server: `owner_id` is whose
-- it is now, so a trade moves a pet by changing this one row. A pet asked for
-- has no data until it is given. A row goes when its pet is received.
CREATE TABLE pets (
  id uuid PRIMARY KEY,
  trade_id uuid NOT NULL REFERENCES trades (id) ON DELETE CASCADE,
  side text NOT NULL CHECK (side IN ('from', 'to')),
  owner_id uuid REFERENCES players (id) ON DELETE CASCADE,
  -- The pet's id in its owner's game when it was offered or asked for.
  local_id text NOT NULL,
  breed text NOT NULL,
  name text NOT NULL,
  data jsonb,
  UNIQUE (trade_id, side, local_id)
);
CREATE INDEX pets_owner ON pets (owner_id);
