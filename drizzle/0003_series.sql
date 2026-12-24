-- Keep identity and networking confined to the expiring room.
ALTER TABLE bouts ADD COLUMN game_no INTEGER NOT NULL DEFAULT 1;
--> statement-breakpoint
ALTER TABLE bouts ADD COLUMN trace TEXT;
--> statement-breakpoint
ALTER TABLE bouts ADD COLUMN choice_a TEXT;
--> statement-breakpoint
ALTER TABLE bouts ADD COLUMN choice_b TEXT;
--> statement-breakpoint
ALTER TABLE bouts ADD COLUMN wins_a INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE bouts ADD COLUMN wins_b INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE bouts ADD COLUMN departed INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
CREATE TABLE match_stats (
  trace TEXT PRIMARY KEY,
  recorded INTEGER NOT NULL,
  ranked INTEGER NOT NULL,
  hero TEXT NOT NULL,
  rival TEXT,
  arena TEXT NOT NULL,
  winner INTEGER,
  finish TEXT,
  rounds_a INTEGER,
  rounds_b INTEGER,
  switch_at INTEGER,
  switch_reason TEXT,
  summary_a TEXT,
  summary_b TEXT
);
--> statement-breakpoint
CREATE INDEX stats_age ON match_stats(recorded);
