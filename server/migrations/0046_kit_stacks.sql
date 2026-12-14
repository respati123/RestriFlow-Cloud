-- Stacks are kit items of kind stack. applies_to lists the roles whose rules file gets the stack's rules.
ALTER TABLE kit_items DROP CONSTRAINT IF EXISTS kit_items_kind_check;
ALTER TABLE kit_items ADD CONSTRAINT kit_items_kind_check CHECK (kind IN ('role', 'skill', 'workflow', 'stack'));
ALTER TABLE kit_items ADD COLUMN IF NOT EXISTS applies_to TEXT[] NOT NULL DEFAULT '{}';

ALTER TABLE kit_published_items DROP CONSTRAINT IF EXISTS kit_published_items_kind_check;
ALTER TABLE kit_published_items ADD CONSTRAINT kit_published_items_kind_check CHECK (kind IN ('role', 'skill', 'workflow', 'stack'));
ALTER TABLE kit_published_items ADD COLUMN IF NOT EXISTS applies_to TEXT[] NOT NULL DEFAULT '{}';

-- The stacks a workspace uses. Drafts (published = false) become live with the workspace's next publish.
CREATE TABLE IF NOT EXISTS kit_stack_picks (
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 64),
  published BOOLEAN NOT NULL,
  PRIMARY KEY (workspace_id, name, published)
);

-- A workspace role whose default changed while the workspace overrides that role. Cleared when the owner publishes.
CREATE TABLE IF NOT EXISTS kit_role_notices (
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('pm', 'tech_lead', 'backend', 'frontend', 'mobile', 'qa', 'ui_ux', 'devops')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (workspace_id, role)
);
