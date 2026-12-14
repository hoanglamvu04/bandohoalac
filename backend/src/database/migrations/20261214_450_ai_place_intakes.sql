-- HOLA AI intake: leads may have no coordinates; never use fake map points.
CREATE TABLE IF NOT EXISTS ai_place_intakes (
 id bigserial PRIMARY KEY,
 fingerprint text NOT NULL UNIQUE CHECK(fingerprint ~ '^[0-9a-f]{64}$'),
 data jsonb NOT NULL CHECK(jsonb_typeof(data)='object' AND octet_length(data::text)<=65536),
 reviewed_data jsonb CHECK(reviewed_data IS NULL OR (jsonb_typeof(reviewed_data)='object' AND octet_length(reviewed_data::text)<=65536)),
 name_key text NOT NULL,
 location geometry(Point,4326),
 status text NOT NULL DEFAULT 'REVIEW' CHECK(status IN ('REVIEW','DRAFT_CREATED','REJECTED')),
 place_id bigint UNIQUE REFERENCES places(id) ON DELETE SET NULL,
 created_by bigint REFERENCES users(id) ON DELETE SET NULL,
 reviewed_by bigint REFERENCES users(id) ON DELETE SET NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 reviewed_at timestamptz
);
CREATE INDEX IF NOT EXISTS ai_place_intakes_review_idx ON ai_place_intakes(status,id DESC);
CREATE INDEX IF NOT EXISTS ai_place_intakes_name_idx ON ai_place_intakes(name_key);
CREATE INDEX IF NOT EXISTS ai_place_intakes_location_idx ON ai_place_intakes USING gist(location);
