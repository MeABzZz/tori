-- Restore the roster used by the public Tori directory. Do not seed real keys on preview.
CREATE TABLE IF NOT EXISTS tori_preview_members (
  pubkey TEXT PRIMARY KEY,
  disabled INTEGER NOT NULL DEFAULT 0 CHECK(disabled IN (0,1))
);
