-- A test case says whether it checks a success or a failure. Old rows stay NULL.
ALTER TABLE story_test_cases ADD COLUMN IF NOT EXISTS kind TEXT CHECK (kind IN ('positive', 'negative'));

-- The tech lead approves a ticket before it counts as Ready.
ALTER TABLE issue_ticket_details ADD COLUMN IF NOT EXISTS approved_by TEXT REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE issue_ticket_details ADD COLUMN IF NOT EXISTS approved_at TIMESTAMPTZ;
