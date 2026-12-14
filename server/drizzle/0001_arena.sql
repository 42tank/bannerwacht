ALTER TABLE duels ADD COLUMN ranked INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE duels ADD COLUMN deadline INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
CREATE INDEX running_red ON duels(ranked, host);
--> statement-breakpoint
CREATE INDEX running_blue ON duels(ranked, guest);
--> statement-breakpoint
CREATE INDEX due_matches ON duels(ranked, deadline);
--> statement-breakpoint
CREATE TABLE seekers (
  ticket TEXT PRIMARY KEY NOT NULL,
  player TEXT NOT NULL,
  seen INTEGER NOT NULL,
  cancelled INTEGER NOT NULL DEFAULT 0
);
--> statement-breakpoint
CREATE INDEX active_seekers ON seekers(cancelled, seen);
--> statement-breakpoint
CREATE TABLE results (
  id TEXT PRIMARY KEY NOT NULL,
  red TEXT NOT NULL,
  blue TEXT NOT NULL,
  winner INTEGER NOT NULL CHECK(winner IN (-1, 0, 1))
);
