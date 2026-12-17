-- Branches made before the base column (0049) get the head they were made from. The first commit of a branch has that
-- head as its parent. A branch with no commits has not moved, so its own head is its base. A new collection has no
-- head and stays with an empty base.
UPDATE collection_branches b
SET base_commit_id = COALESCE(
  (SELECT c.parent_ids->>0 FROM commits c WHERE c.branch_id = b.id ORDER BY c.created_at, c.id LIMIT 1),
  CASE WHEN NOT EXISTS (SELECT 1 FROM commits c WHERE c.branch_id = b.id) THEN b.head_commit_id END
)
WHERE b.name <> 'main' AND b.base_commit_id IS NULL;
