-- Push notifications. One row per device that turned them on. No account and no user id: the
-- push endpoint (a long random URL from Apple, Google, Mozilla or Microsoft) identifies the device.
-- Stored: the endpoint and its keys, the device's time zone and reminder times. No assignments,
-- moods, sleep logs or anything else from the app.

CREATE TABLE push_subs (
  endpoint TEXT PRIMARY KEY,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  time_zone TEXT NOT NULL,
  check_in_on INTEGER NOT NULL DEFAULT 0,
  check_in_time TEXT,                   -- HH:mm, local
  last_check_in TEXT,                   -- local date of the last check-in push, or of the check-in itself
  wind_down_on INTEGER NOT NULL DEFAULT 0,
  wind_downs TEXT,                      -- JSON [{ at: epoch ms, bed: "HH:mm" }] for the next two weeks
  last_wind_down_at INTEGER,
  fails INTEGER NOT NULL DEFAULT 0,     -- send failures in a row; the row is dropped after 10
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
