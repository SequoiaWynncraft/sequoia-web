export const trackerSchema = `
  CREATE TABLE IF NOT EXISTS raid_events (
    id TEXT PRIMARY KEY NOT NULL,
    slug TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    starts_at TEXT NOT NULL,
    ends_at TEXT NOT NULL,
    tracking TEXT NOT NULL CHECK (tracking IN ('mod', 'wars', 'api')),
    raid TEXT CHECK (raid IS NULL OR tracking = 'mod'),
    created_at TEXT NOT NULL,
    finished INTEGER NOT NULL DEFAULT 0 CHECK (finished = 0 OR tracking = 'api')
  ) STRICT;
  CREATE TABLE IF NOT EXISTS raid_results (
    event_id TEXT NOT NULL REFERENCES raid_events(id),
    place INTEGER NOT NULL,
    player_uuid TEXT NOT NULL,
    username TEXT NOT NULL,
    rank TEXT NOT NULL,
    raids INTEGER NOT NULL,
    PRIMARY KEY (event_id, place)
  ) STRICT;
`;
