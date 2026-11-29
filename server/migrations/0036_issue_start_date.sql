-- Release 3. An issue may carry a start date for the timeline. Without one, the timeline uses the dates of its sprint.
ALTER TABLE issues ADD COLUMN IF NOT EXISTS start_date DATE;
ALTER TABLE issues DROP CONSTRAINT IF EXISTS issues_start_before_due;
ALTER TABLE issues ADD CONSTRAINT issues_start_before_due CHECK (start_date IS NULL OR due_date IS NULL OR start_date <= due_date);
