-- Support multi-actor Sequence diagrams alongside Flowchart diagrams on product_flows.
ALTER TABLE product_flows
  ADD COLUMN IF NOT EXISTS diagram_kind TEXT NOT NULL DEFAULT 'flowchart'
    CHECK (diagram_kind IN ('flowchart', 'sequence')),
  ADD COLUMN IF NOT EXISTS sequence_data JSONB;
