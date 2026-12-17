-- Workspace branches are rows of collection_branches with no collection_key. The per-collection branches of 0003-0050 and
-- their commits stay as they are, and workspace branch lookups filter them out.
ALTER TABLE collection_branches ALTER COLUMN collection_key DROP NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS collection_branches_workspace_live_name_idx ON collection_branches (workspace_id, name) WHERE deleted_at IS NULL AND collection_key IS NULL;
