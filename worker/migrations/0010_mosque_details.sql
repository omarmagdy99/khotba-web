-- Mosque survey filled by mosque managers. Apply once to each region database.
-- verified_at: set only when the phone owner was proven (admin-issued temporary
-- password, or Telegram reset). Existing accounts start unverified.
ALTER TABLE mosque_accounts ADD COLUMN verified_at TEXT;

CREATE TABLE IF NOT EXISTS mosque_details (
  mosque_id TEXT PRIMARY KEY REFERENCES mosques(id) ON DELETE CASCADE,
  draft TEXT NOT NULL,
  submitted TEXT,
  version INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL,
  updated_by TEXT NOT NULL,
  submitted_at TEXT,
  submitted_by TEXT
);
