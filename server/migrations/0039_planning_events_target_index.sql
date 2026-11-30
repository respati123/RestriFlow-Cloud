-- The activity of one issue is read by its target, newest first.
CREATE INDEX IF NOT EXISTS planning_events_target_idx ON planning_events(target_kind, target_id, created_at DESC);
