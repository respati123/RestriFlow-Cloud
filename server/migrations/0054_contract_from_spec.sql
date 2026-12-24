-- The API contract is built from the spec now, not from the design.
UPDATE planning_document_versions v
SET source_version = s.current_version
FROM planning_documents c
JOIN planning_documents s ON s.epic_id = c.epic_id AND s.kind = 'spec' AND s.status NOT IN ('superseded', 'discarded')
WHERE v.document_id = c.id AND v.version = c.current_version AND c.kind = 'contract';

UPDATE planning_documents c
SET source_document_id = s.id
FROM planning_documents s
WHERE c.kind = 'contract' AND s.epic_id = c.epic_id AND s.kind = 'spec' AND s.status NOT IN ('superseded', 'discarded');
