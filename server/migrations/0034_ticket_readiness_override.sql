-- Release 1. A human tech lead may let a ticket start before every readiness rule passes, with a reason.
ALTER TABLE issue_ticket_details ADD COLUMN IF NOT EXISTS readiness_override_by TEXT REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE issue_ticket_details ADD COLUMN IF NOT EXISTS readiness_override_at TIMESTAMPTZ;
ALTER TABLE issue_ticket_details ADD COLUMN IF NOT EXISTS readiness_override_reason TEXT NOT NULL DEFAULT '' CHECK (char_length(readiness_override_reason) <= 500);
