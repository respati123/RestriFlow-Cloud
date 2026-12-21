-- One set of knowledge pages per workspace. Every save is kept as a version, and a delete only hides the page.
CREATE TABLE IF NOT EXISTS knowledge_pages (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  slug TEXT NOT NULL,
  title TEXT NOT NULL,
  summary TEXT NOT NULL,
  category TEXT NOT NULL,
  area TEXT,
  body TEXT NOT NULL,
  version INTEGER NOT NULL,
  updated_by TEXT NOT NULL REFERENCES users(id),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  deleted_at TIMESTAMPTZ,
  UNIQUE (workspace_id, slug)
);
CREATE TABLE IF NOT EXISTS knowledge_page_versions (
  page_id TEXT NOT NULL REFERENCES knowledge_pages(id) ON DELETE CASCADE,
  version INTEGER NOT NULL,
  title TEXT NOT NULL,
  summary TEXT NOT NULL,
  category TEXT NOT NULL,
  area TEXT,
  body TEXT NOT NULL,
  saved_by TEXT NOT NULL REFERENCES users(id),
  saved_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  api_key_id TEXT,
  PRIMARY KEY (page_id, version)
);
