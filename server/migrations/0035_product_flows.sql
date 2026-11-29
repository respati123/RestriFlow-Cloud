-- Release 2. End-to-end product flow diagrams per project, linked to epics, issues, and synced API requests.
CREATE TABLE IF NOT EXISTS product_flows (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (char_length(trim(name)) BETWEEN 1 AND 120),
  description TEXT NOT NULL DEFAULT '' CHECK (char_length(description) <= 2000),
  nodes JSONB NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(nodes) = 'array' AND jsonb_array_length(nodes) <= 200),
  edges JSONB NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(edges) = 'array' AND jsonb_array_length(edges) <= 400),
  version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  updated_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_product_flows_project ON product_flows (project_id, updated_at DESC);
