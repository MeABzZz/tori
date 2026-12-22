-- Compatible with existing production follow rows. No rewrite or seeded identities.
CREATE TABLE IF NOT EXISTS tori_follow_lists (
  pubkey TEXT PRIMARY KEY REFERENCES tori_identities(pubkey),
  revision INTEGER NOT NULL DEFAULT 0,
  event TEXT
);
CREATE TABLE IF NOT EXISTS tori_follow_alerts (
  recipient TEXT NOT NULL REFERENCES tori_identities(pubkey),
  actor TEXT NOT NULL REFERENCES tori_identities(pubkey),
  created_at INTEGER NOT NULL,
  PRIMARY KEY(recipient, actor)
);
CREATE INDEX IF NOT EXISTS tori_follow_alerts_recipient_time
  ON tori_follow_alerts(recipient, created_at DESC);
