-- Scope workspace stack picks per stack-enabled role (backend, frontend, mobile).
ALTER TABLE kit_stack_picks ADD COLUMN IF NOT EXISTS role TEXT;
UPDATE kit_stack_picks SET role = 'backend' WHERE role IS NULL;
ALTER TABLE kit_stack_picks ALTER COLUMN role SET NOT NULL;
ALTER TABLE kit_stack_picks DROP CONSTRAINT IF EXISTS kit_stack_picks_role_check;
ALTER TABLE kit_stack_picks ADD CONSTRAINT kit_stack_picks_role_check CHECK (role IN ('backend', 'frontend', 'mobile'));
ALTER TABLE kit_stack_picks DROP CONSTRAINT IF EXISTS kit_stack_picks_pkey;
ALTER TABLE kit_stack_picks ADD PRIMARY KEY (workspace_id, role, name, published);
