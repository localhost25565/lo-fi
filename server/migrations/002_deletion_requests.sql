-- Accounts asked to be deleted from the web page (no game needed). Deleted after
-- a wait unless someone signs in to the account first, which cancels the request.
CREATE TABLE deletion_requests (
  player_id uuid PRIMARY KEY REFERENCES players (id) ON DELETE CASCADE,
  requested_at timestamptz NOT NULL
);
