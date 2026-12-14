-- The default publish that last changed each role. A workspace raises its role version on read, so the version takes this time and publisher.
CREATE TABLE IF NOT EXISTS kit_role_changes (
  role TEXT PRIMARY KEY,
  changed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  changed_by TEXT REFERENCES users(id) ON DELETE SET NULL
);
