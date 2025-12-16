CREATE TABLE IF NOT EXISTS findings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  source TEXT NOT NULL,
  title TEXT NOT NULL,
  url TEXT NOT NULL,
  summary TEXT,
  published_at TEXT,
  raw_json TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS opportunities (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  url TEXT UNIQUE NOT NULL,
  title TEXT NOT NULL,
  chain TEXT,
  type TEXT,
  score INTEGER NOT NULL,
  reasons TEXT,
  status TEXT NOT NULL DEFAULT 'new',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS intents (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL,
  payload TEXT NOT NULL,
  scheduled_for TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'queued',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS trade_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ts TEXT NOT NULL,
  wallet_id TEXT NOT NULL,
  chain TEXT NOT NULL,
  protocol TEXT,
  action TEXT,
  from_token TEXT,
  from_amt TEXT,
  to_token TEXT,
  to_amt TEXT,
  fees_usd REAL DEFAULT 0,
  tx_hash TEXT,
  tx_url TEXT,
  gas_used INTEGER,
  gas_price_gwei REAL,
  gas_fee_native REAL,
  gas_fee_usd REAL,
  usd_in REAL,
  usd_out REAL,
  notes TEXT
);
