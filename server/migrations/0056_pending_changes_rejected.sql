-- A rejected waiting change is never committed and is not offered to a desktop app again. The row stays, so it is known who rejected it.
ALTER TABLE branch_pending_changes ADD COLUMN IF NOT EXISTS rejected_at TIMESTAMPTZ;
ALTER TABLE branch_pending_changes ADD COLUMN IF NOT EXISTS rejected_by TEXT REFERENCES users(id) ON DELETE SET NULL;
