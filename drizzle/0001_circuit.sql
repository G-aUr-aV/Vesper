CREATE TABLE fighters (
  pid TEXT PRIMARY KEY,
  handle TEXT NOT NULL,
  rating INTEGER NOT NULL DEFAULT 1200,
  wins INTEGER NOT NULL DEFAULT 0,
  played INTEGER NOT NULL DEFAULT 0,
  joined INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE bouts (
  code TEXT PRIMARY KEY,
  created INTEGER NOT NULL,
  expires INTEGER NOT NULL,
  ranked INTEGER NOT NULL,
  host TEXT NOT NULL,
  guest TEXT,
  active_a INTEGER NOT NULL,
  active_b INTEGER NOT NULL DEFAULT 0,
  hero TEXT NOT NULL,
  arena TEXT NOT NULL,
  costume_a TEXT NOT NULL,
  costume_b TEXT,
  direct INTEGER NOT NULL,
  ready_a INTEGER NOT NULL DEFAULT 0,
  ready_b INTEGER NOT NULL DEFAULT 0,
  offer TEXT,
  answer TEXT,
  relay_a TEXT,
  relay_b TEXT,
  tape_a TEXT,
  tape_b TEXT,
  outcome INTEGER,
  change INTEGER,
  status TEXT NOT NULL DEFAULT 'open'
);
--> statement-breakpoint
CREATE INDEX open_bouts ON bouts(status, ranked, created);
--> statement-breakpoint
CREATE INDEX expired_bouts ON bouts(expires);
--> statement-breakpoint
CREATE INDEX player_rank ON fighters(rating DESC, wins DESC, joined);
--> statement-breakpoint
CREATE UNIQUE INDEX one_search ON bouts(host) WHERE status='open';
