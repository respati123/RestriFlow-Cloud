-- A branch remembers the head it was made from (its base), so a merge can tell what the branch changed.
-- NULL means an empty base: a new collection, or a branch made before this migration. A merge against an empty base
-- never drops a request silently. A request that differs on both sides becomes a conflict.
ALTER TABLE collection_branches ADD COLUMN IF NOT EXISTS base_commit_id TEXT;
ALTER TABLE collection_branches ADD COLUMN IF NOT EXISTS description TEXT NOT NULL DEFAULT '';
-- A merged branch is closed: it keeps its history, and nothing can be written to it again.
ALTER TABLE collection_branches ADD COLUMN IF NOT EXISTS merged_at TIMESTAMPTZ;
