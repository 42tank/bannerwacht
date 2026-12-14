CREATE TABLE duels (
  id TEXT PRIMARY KEY NOT NULL,
  host TEXT NOT NULL,
  guest TEXT,
  invitation TEXT NOT NULL,
  revision INTEGER NOT NULL,
  state TEXT NOT NULL,
  expires INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX duels_expiry ON duels(expires);
