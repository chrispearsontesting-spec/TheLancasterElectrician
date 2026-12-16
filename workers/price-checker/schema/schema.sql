-- Trac3 price checker (D1 / SQLite). Current prices + daily price history.
CREATE TABLE IF NOT EXISTS offers (
  id          TEXT PRIMARY KEY,      -- "<seller>:<product id>"
  seller      TEXT NOT NULL,
  src         TEXT NOT NULL DEFAULT 'retailer',   -- 'retailer' | 'ebay' (eBay stays empty while the stub is off)
  part        TEXT NOT NULL,         -- tyres | oil | oilfilter | ...
  brand       TEXT,
  title       TEXT,
  part_no     TEXT,                  -- MPN as the retailer wrote it
  cond        TEXT NOT NULL DEFAULT 'new',
  price       REAL NOT NULL,         -- GBP inc VAT, each
  post        REAL,
  url         TEXT NOT NULL,         -- affiliate link
  rim_price   TEXT,                  -- tyres: JSON {"17": 62.99}
  visc        TEXT,                  -- oil: "5W-30"
  specs       TEXT,                  -- oil: JSON array
  -- match keys
  size_key    TEXT,                  -- tyres: "225/45R17"
  rim         TEXT,
  mpn_key     TEXT,                  -- MPN, upper case, letters/digits only
  ean_key     TEXT,
  first_seen  TEXT NOT NULL,
  last_seen   TEXT NOT NULL,
  active      INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX IF NOT EXISTS offers_part   ON offers (part, active);
CREATE INDEX IF NOT EXISTS offers_size   ON offers (size_key);
CREATE INDEX IF NOT EXISTS offers_mpn    ON offers (mpn_key);
CREATE INDEX IF NOT EXISTS offers_ean    ON offers (ean_key);
CREATE INDEX IF NOT EXISTS offers_seller ON offers (seller, active);

-- One row per offer per day, written only when the price or postage changed (plus the first day).
CREATE TABLE IF NOT EXISTS price_history (
  offer_id  TEXT NOT NULL,
  day       TEXT NOT NULL,           -- YYYY-MM-DD
  price     REAL NOT NULL,
  post      REAL,
  PRIMARY KEY (offer_id, day)
);

CREATE TABLE IF NOT EXISTS vouchers (
  seller    TEXT PRIMARY KEY,
  code      TEXT NOT NULL,
  code_pct  REAL,
  code_off  REAL,
  ends      TEXT,
  updated   TEXT NOT NULL
);

-- One row per seller per daily run (for checking what happened).
CREATE TABLE IF NOT EXISTS feed_runs (
  run_at    TEXT NOT NULL,
  source    TEXT NOT NULL,
  ok        INTEGER,
  seen      INTEGER,
  kept      INTEGER,
  note      TEXT
);
