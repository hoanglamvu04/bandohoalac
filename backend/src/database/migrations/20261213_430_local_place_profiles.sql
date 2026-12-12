-- Local First LF04/05: additive, no rewrite of existing places or catalogs.
CREATE TABLE IF NOT EXISTS local_place_profiles (
  place_id BIGINT PRIMARY KEY REFERENCES places(id) ON DELETE CASCADE,
  category_slug TEXT NOT NULL CHECK (char_length(category_slug) BETWEEN 1 AND 80),
  data JSONB NOT NULL CHECK (jsonb_typeof(data)='object' AND octet_length(data::text)<=32768),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
