ALTER TABLE sessions DROP CONSTRAINT IF EXISTS sessions_client_check;
ALTER TABLE sessions ADD CONSTRAINT sessions_client_check CHECK (client IN ('web', 'desktop', 'cli'));
-- The playbook read of a command line session, which stands in for an MCP key's guide fields.
ALTER TABLE sessions ADD COLUMN IF NOT EXISTS guide_version TEXT;
ALTER TABLE sessions ADD COLUMN IF NOT EXISTS guide_read_at TIMESTAMPTZ;
