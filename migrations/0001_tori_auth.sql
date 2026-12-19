CREATE TABLE tori_invites (
  email_hash TEXT PRIMARY KEY,
  revoked INTEGER NOT NULL DEFAULT 0 CHECK(revoked IN (0,1))
);
CREATE TABLE tori_identities (
  auth_id TEXT PRIMARY KEY,
  pubkey TEXT UNIQUE NOT NULL,
  sealed_key TEXT NOT NULL,
  disabled INTEGER NOT NULL DEFAULT 0 CHECK(disabled IN (0,1))
);
CREATE TABLE tori_sessions (
  token_hash TEXT PRIMARY KEY,
  auth_id TEXT NOT NULL REFERENCES tori_identities(auth_id),
  expires_at INTEGER NOT NULL
);
CREATE INDEX tori_sessions_expiry ON tori_sessions(expires_at);
CREATE TABLE tori_rate (
  bucket TEXT PRIMARY KEY, hits INTEGER NOT NULL, expires_at INTEGER NOT NULL
);
CREATE INDEX tori_rate_expiry ON tori_rate(expires_at);
