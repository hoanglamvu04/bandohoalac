-- AI06–AI09: additive review/enrichment history; never rewrite place data.
BEGIN;
ALTER TABLE ai_place_intakes ADD COLUMN IF NOT EXISTS enriched_place_id bigint REFERENCES places(id) ON DELETE SET NULL;
ALTER TABLE ai_place_intakes ADD COLUMN IF NOT EXISTS enrichment_revision_id bigint REFERENCES place_revisions(id) ON DELETE SET NULL;
ALTER TABLE ai_place_intakes ADD COLUMN IF NOT EXISTS enrichment_after_hash text;
ALTER TABLE ai_place_intakes ADD COLUMN IF NOT EXISTS enriched_fields text[] NOT NULL DEFAULT '{}';
ALTER TABLE ai_place_intakes DROP CONSTRAINT IF EXISTS ai_place_intakes_status_check;
ALTER TABLE ai_place_intakes ADD CONSTRAINT ai_place_intakes_status_check CHECK(status IN ('REVIEW','DRAFT_CREATED','REJECTED','ENRICHED','ROLLED_BACK'));
CREATE INDEX IF NOT EXISTS ai_place_intakes_enriched_idx ON ai_place_intakes(enriched_place_id);
CREATE INDEX IF NOT EXISTS ai_place_intake_audit_idx ON audit_logs(id DESC) WHERE entity_type='AI_PLACE_INTAKE';
COMMIT;
