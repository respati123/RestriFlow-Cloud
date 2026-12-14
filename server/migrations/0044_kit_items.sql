-- The kit replaces the role_skills table of 0043 (rules, skills and workflows per role). Its seed rows go with it.
DROP TABLE IF EXISTS role_skills;

CREATE TABLE IF NOT EXISTS kit_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id TEXT REFERENCES workspaces(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('role', 'skill', 'workflow')),
  role TEXT NOT NULL CHECK (role IN ('common', 'pm', 'tech_lead', 'backend', 'frontend', 'mobile', 'qa', 'ui_ux', 'devops')),
  name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 64),
  description TEXT NOT NULL DEFAULT '' CHECK (length(description) <= 1024),
  uses TEXT[] NOT NULL DEFAULT '{}',
  steps JSONB NOT NULL DEFAULT '[]'::jsonb,
  files JSONB NOT NULL,
  updated_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS kit_items_default_name_idx ON kit_items (name) WHERE workspace_id IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS kit_items_workspace_name_idx ON kit_items (workspace_id, name) WHERE workspace_id IS NOT NULL;
