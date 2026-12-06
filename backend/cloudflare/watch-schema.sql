CREATE TABLE IF NOT EXISTS watch_registrations (
  id TEXT PRIMARY KEY,
  trade TEXT NOT NULL,
  role TEXT NOT NULL,
  token TEXT NOT NULL,
  baseline TEXT NOT NULL,
  rate REAL NOT NULL,
  agreed_at INTEGER NOT NULL,
  replay TEXT,
  next_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS watch_registrations_due ON watch_registrations(next_at);
CREATE INDEX IF NOT EXISTS watch_registrations_trade ON watch_registrations(trade);
CREATE INDEX IF NOT EXISTS watch_registrations_token ON watch_registrations(token);

CREATE TABLE IF NOT EXISTS watch_limits (
  wallet TEXT PRIMARY KEY,
  window INTEGER NOT NULL,
  count INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS watch_state (
  trade TEXT PRIMARY KEY,
  alarms TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS watch_widget_verdicts (
  trade TEXT PRIMARY KEY,
  verdict TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS watch_runner (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  owner TEXT NOT NULL,
  until INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS watch_receipts (
  id TEXT PRIMARY KEY,
  token TEXT NOT NULL,
  next_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS watch_receipts_due ON watch_receipts(next_at);
