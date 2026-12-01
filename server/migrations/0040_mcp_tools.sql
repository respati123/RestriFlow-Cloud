CREATE TABLE IF NOT EXISTS mcp_tools (
  app TEXT NOT NULL CHECK (app IN ('restriflow', 'dbdesign')),
  name TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  category TEXT NOT NULL,
  input_schema JSONB NOT NULL,
  annotations JSONB NOT NULL DEFAULT '{}'::jsonb,
  roles TEXT[] NOT NULL DEFAULT '{}',
  synced_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (app, name)
);

CREATE INDEX IF NOT EXISTS mcp_tools_category_idx ON mcp_tools (app, category);
