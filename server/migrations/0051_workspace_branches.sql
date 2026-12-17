-- Branches belong to the workspace, as in git: one main and named branches for the whole API docs tree.
-- The per-collection branches of 0003-0050 are removed with their commits. The feature has not shipped to users.
DELETE FROM collection_branches;
DROP INDEX IF EXISTS collection_branches_live_name_idx;
ALTER TABLE collection_branches DROP COLUMN IF EXISTS collection_key;
CREATE UNIQUE INDEX IF NOT EXISTS collection_branches_live_name_idx ON collection_branches (workspace_id, name) WHERE deleted_at IS NULL;
