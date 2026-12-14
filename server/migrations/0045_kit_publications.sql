-- The published kit, which agents and downloads read. kit_items keeps the drafts, and a publish copies a scope's drafts here.
CREATE TABLE IF NOT EXISTS kit_published_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id TEXT REFERENCES workspaces(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('role', 'skill', 'workflow')),
  role TEXT NOT NULL CHECK (role IN ('common', 'pm', 'tech_lead', 'backend', 'frontend', 'mobile', 'qa', 'ui_ux', 'devops')),
  name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 64),
  description TEXT NOT NULL DEFAULT '' CHECK (length(description) <= 1024),
  uses TEXT[] NOT NULL DEFAULT '{}',
  steps JSONB NOT NULL DEFAULT '[]'::jsonb,
  files JSONB NOT NULL,
  published_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS kit_published_default_name_idx ON kit_published_items (name) WHERE workspace_id IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS kit_published_workspace_name_idx ON kit_published_items (workspace_id, name) WHERE workspace_id IS NOT NULL;

-- One row per version of a role as one workspace sees it. The bundle is what an install of that version receives.
CREATE TABLE IF NOT EXISTS kit_role_versions (
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('pm', 'tech_lead', 'backend', 'frontend', 'mobile', 'qa', 'ui_ux', 'devops')),
  version INTEGER NOT NULL CHECK (version >= 1),
  content_hash TEXT NOT NULL,
  bundle JSONB NOT NULL,
  published_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  published_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (workspace_id, role, version)
);
