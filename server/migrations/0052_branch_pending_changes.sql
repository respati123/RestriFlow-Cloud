-- Changes sent through the API tools wait here until a commit is asked for. Nothing reaches a branch head before that.
-- A waiting change is one bundle: all of its operations are committed together, as one commit.
CREATE TABLE IF NOT EXISTS branch_pending_changes (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  branch_id TEXT NOT NULL REFERENCES collection_branches(id) ON DELETE CASCADE,
  author_id TEXT NOT NULL REFERENCES users(id),
  operations JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  committed_commit_id TEXT
);
CREATE INDEX IF NOT EXISTS branch_pending_changes_waiting_idx ON branch_pending_changes (branch_id, created_at, id) WHERE committed_commit_id IS NULL;
