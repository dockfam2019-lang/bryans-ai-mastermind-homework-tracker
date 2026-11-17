-- Academy leaderboard. Only what the leaderboard needs is stored: no email, no real name,
-- no assignments, moods, sleep or gym details. See docs/ACADEMY-LEADERBOARD.md.

CREATE TABLE users (
  id TEXT PRIMARY KEY,
  google_sub TEXT NOT NULL UNIQUE,      -- Google's stable account id, used only to recognise returning sign-ins
  display_name TEXT,                    -- chosen by the student; null until they join the leaderboard
  grade INTEGER,                        -- optional, 1 to 12
  joined_at INTEGER,                    -- set when they opt in; null means signed in but not on any board
  friend_code TEXT NOT NULL UNIQUE,
  created_at INTEGER NOT NULL
);

CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY,          -- SHA-256 of the cookie value; the raw token is never stored
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL
);
CREATE INDEX sessions_user ON sessions(user_id);

CREATE TABLE weekly_scores (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  week TEXT NOT NULL,                   -- the Monday that starts the week, YYYY-MM-DD
  xp INTEGER NOT NULL,
  focus_min INTEGER NOT NULL,
  on_time INTEGER NOT NULL,             -- assignments finished on or before the due date
  streak INTEGER NOT NULL,              -- best current streak, hobby or gym
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, week)
);
CREATE INDEX weekly_scores_week ON weekly_scores(week, xp DESC);

CREATE TABLE classes (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  join_code TEXT NOT NULL UNIQUE,
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE class_members (
  class_id TEXT NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  PRIMARY KEY (class_id, user_id)
);
CREATE INDEX class_members_user ON class_members(user_id);

-- A friendship is mutual once both people have added each other's code.
CREATE TABLE friend_links (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  friend_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, friend_id)
);
CREATE INDEX friend_links_friend ON friend_links(friend_id);

CREATE TABLE rate_limits (
  bucket TEXT PRIMARY KEY,              -- e.g. "scores:<user id>" or "auth:<ip>"
  count INTEGER NOT NULL,
  window_start INTEGER NOT NULL
);
