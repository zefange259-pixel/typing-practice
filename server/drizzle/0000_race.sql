CREATE TABLE race_sessions (
  id TEXT PRIMARY KEY,
  player TEXT NOT NULL,
  name TEXT NOT NULL,
  started_at INTEGER NOT NULL,
  result_at INTEGER,
  words INTEGER,
  accuracy INTEGER
);
--> statement-breakpoint
CREATE INDEX races_player_time ON race_sessions(player, started_at DESC);
--> statement-breakpoint
CREATE INDEX races_expiration ON race_sessions(started_at);
--> statement-breakpoint
CREATE TABLE race_scores (
  player TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  words INTEGER NOT NULL,
  accuracy INTEGER NOT NULL,
  achieved_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX scores_rank ON race_scores(words DESC, accuracy DESC, achieved_at, player);
