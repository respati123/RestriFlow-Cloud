CREATE TABLE IF NOT EXISTS project_releases (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'planned' CHECK (status IN ('planned', 'released', 'archived')),
  target_date DATE NULL,
  released_at TIMESTAMPTZ NULL,
  release_notes TEXT NOT NULL DEFAULT '',
  checklist JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_by TEXT NULL REFERENCES users(id) ON DELETE SET NULL,
  updated_by TEXT NULL REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS project_releases_project_name_uidx
  ON project_releases (project_id, lower(name));

CREATE INDEX IF NOT EXISTS project_releases_project_status_idx
  ON project_releases (project_id, status, created_at DESC);

ALTER TABLE issues
  ADD COLUMN IF NOT EXISTS release_id TEXT NULL REFERENCES project_releases(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS issues_release_id_idx
  ON issues (release_id) WHERE release_id IS NOT NULL;
