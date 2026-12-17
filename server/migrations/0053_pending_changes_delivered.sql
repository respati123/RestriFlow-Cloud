-- A waiting change is delivered when a desktop app pulls the branch. From then on the desktop app commits it, and the
-- MCP push does not commit it.
ALTER TABLE branch_pending_changes ADD COLUMN IF NOT EXISTS delivered_at TIMESTAMPTZ;
