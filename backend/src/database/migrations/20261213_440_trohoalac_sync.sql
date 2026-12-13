-- HM9: isolated authoritative-source snapshot. Never creates or mutates native places.
CREATE TABLE IF NOT EXISTS trohoalac_sync_state (
 source text PRIMARY KEY CHECK(source='trohoalac'),
 generated_at timestamptz,
 expires_at timestamptz,
 snapshot_id text CHECK(snapshot_id IS NULL OR snapshot_id ~ '^[0-9a-f]{64}$'),
 active_count integer NOT NULL DEFAULT 0 CHECK(active_count BETWEEN 0 AND 500)
);
INSERT INTO trohoalac_sync_state(source) VALUES('trohoalac') ON CONFLICT DO NOTHING;
CREATE TABLE IF NOT EXISTS trohoalac_sync_keys (
 source text PRIMARY KEY REFERENCES trohoalac_sync_state(source),
 key_hash text NOT NULL CHECK(key_hash ~ '^[0-9a-f]{64}$'),
 last4 text NOT NULL CHECK(length(last4)=4),
 created_at timestamptz NOT NULL DEFAULT now(),
 revoked_at timestamptz,
 last_used_at timestamptz
);
CREATE TABLE IF NOT EXISTS trohoalac_rentals (
 id bigserial PRIMARY KEY,
 source text NOT NULL REFERENCES trohoalac_sync_state(source),
 external_id uuid NOT NULL,
 facility_id uuid NOT NULL,
 title text NOT NULL,
 area text NOT NULL,
 room_type text,
 offer_kind text NOT NULL CHECK(offer_kind IN ('rent','transfer','roommate','bed')),
 location geometry(Point,4326) NOT NULL,
 price_vnd numeric CHECK(price_vnd>=0),
 area_m2 numeric CHECK(area_m2>=0),
 status text NOT NULL CHECK(status IN ('available','upcoming','unknown')),
 available_rooms numeric NOT NULL CHECK(available_rooms>=0),
 available_spots numeric NOT NULL CHECK(available_spots>=0),
 images jsonb NOT NULL CHECK(jsonb_typeof(images)='array' AND jsonb_array_length(images)<=5),
 detail_url text NOT NULL,
 updated_at timestamptz NOT NULL,
 expires_at timestamptz NOT NULL,
 active boolean NOT NULL DEFAULT true,
 UNIQUE(source,external_id),
 CHECK(status='available' OR (available_rooms=0 AND available_spots=0))
);
CREATE INDEX IF NOT EXISTS trohoalac_rentals_expiry_idx ON trohoalac_rentals(source,expires_at) WHERE active;
CREATE INDEX IF NOT EXISTS trohoalac_rentals_location_idx ON trohoalac_rentals USING gist(location) WHERE active;
