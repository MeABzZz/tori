-- Aggregate-only metrics. The existing identity row keeps only a boolean so that
-- the same account cannot be counted twice on another device.
CREATE TABLE tori_signup_funnel (
  day TEXT NOT NULL,
  step TEXT NOT NULL CHECK (step IN ('visit', 'signup_start', 'profile_complete')),
  total INTEGER NOT NULL CHECK (total > 0),
  PRIMARY KEY (day, step)
) WITHOUT ROWID;

ALTER TABLE tori_identities
  ADD COLUMN funnel_profile_counted INTEGER NOT NULL DEFAULT 0
  CHECK (funnel_profile_counted IN (0, 1));

-- One conditional UPDATE applies the idempotency flag and aggregate increment
-- atomically, with no new identity-keyed analytics table.
CREATE TRIGGER tori_funnel_count_completed_profile
AFTER UPDATE OF funnel_profile_counted ON tori_identities
WHEN OLD.funnel_profile_counted = 0 AND NEW.funnel_profile_counted = 1
BEGIN
  INSERT INTO tori_signup_funnel(day, step, total)
    VALUES (date('now', '-3 hours'), 'profile_complete', 1)
    ON CONFLICT(day, step) DO UPDATE SET total = total + 1;
END;
