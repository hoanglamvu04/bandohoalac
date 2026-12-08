-- Hola Maps database schema
-- PostgreSQL 14+ with PostGIS extension

CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS unaccent;
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- Immutable wrapper lets PostgreSQL build trigram indexes on accent-folded text.
CREATE OR REPLACE FUNCTION public.hola_unaccent(input TEXT)
RETURNS TEXT
LANGUAGE sql
IMMUTABLE
PARALLEL SAFE
STRICT
AS $$
  SELECT public.unaccent('public.unaccent'::regdictionary, input)
$$;

-- ============================================================
-- USERS
-- ============================================================
CREATE TABLE IF NOT EXISTS users (
  id BIGSERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'USER'
    CHECK (role IN ('USER', 'CONTRIBUTOR', 'MODERATOR', 'ADMIN')),
  avatar_url TEXT,
  bio TEXT,
  points_total INTEGER NOT NULL DEFAULT 0,
  trust_score INTEGER NOT NULL DEFAULT 0,
  approved_count INTEGER NOT NULL DEFAULT 0,
  rejected_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS users_email_idx ON users (email);

-- ============================================================
-- CATEGORIES
-- ============================================================
CREATE TABLE IF NOT EXISTS categories (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  slug TEXT NOT NULL UNIQUE,
  icon TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Core discovery + utility taxonomy. Kept in schema so production migrations
-- receive new categories without running development seed data.
INSERT INTO categories (name, slug, icon) VALUES
  ('Cafe', 'cafe', 'coffee'),
  ('Ăn uống', 'an-uong', 'utensils'),
  ('Homestay', 'homestay', 'home'),
  ('Villa', 'villa', 'building'),
  ('Check-in', 'check-in', 'camera'),
  ('Trải nghiệm', 'trai-nghiem', 'ferris-wheel'),
  ('Khu du lịch', 'khu-du-lich', 'palmtree'),
  ('Trường học', 'truong-hoc', 'school'),
  ('Y tế', 'y-te', 'hospital'),
  ('Siêu thị & cửa hàng', 'sieu-thi', 'shopping-cart'),
  ('Ngân hàng & ATM', 'ngan-hang-atm', 'landmark'),
  ('Nhiên liệu & sạc EV', 'nhien-lieu-sac', 'fuel'),
  ('Cơ quan công cộng', 'co-quan', 'building-2'),
  ('Thể thao', 'the-thao', 'dumbbell'),
  ('Dịch vụ', 'dich-vu', 'wrench'),
  ('Giao thông', 'giao-thong', 'bus'),
  ('Bất động sản', 'bat-dong-san', 'house-key')
ON CONFLICT (slug) DO UPDATE
SET name = EXCLUDED.name,
    icon = EXCLUDED.icon;

-- ============================================================
-- PLACES (single source of truth for every location on the map)
-- ============================================================
CREATE TABLE IF NOT EXISTS places (
  id BIGSERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  description TEXT,
  category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL,
  address TEXT,
  location GEOMETRY(Point, 4326) NOT NULL,
  phone TEXT,
  website TEXT,
  price_level TEXT,
  opening_hours TEXT,
  status TEXT NOT NULL DEFAULT 'PENDING'
    CHECK (status IN ('PENDING', 'PUBLISHED', 'REJECTED', 'ARCHIVED')),
  source TEXT NOT NULL DEFAULT 'ADMIN'
    CHECK (source IN ('ADMIN', 'CTV', 'USER')),
  created_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
  rating_avg NUMERIC(3, 2) NOT NULL DEFAULT 0,
  rating_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS places_location_idx ON places USING GIST (location);
CREATE INDEX IF NOT EXISTS places_status_idx ON places (status);
CREATE INDEX IF NOT EXISTS places_category_idx ON places (category_id);
CREATE INDEX IF NOT EXISTS places_slug_idx ON places (slug);

CREATE INDEX IF NOT EXISTS places_search_trgm_idx
  ON places USING GIN (
    (
      lower(
        public.hola_unaccent(
          COALESCE(name, '') || ' ' ||
          COALESCE(address, '') || ' ' ||
          COALESCE(description, '')
        )
      )
    ) gin_trgm_ops
  );

-- ============================================================
-- PLACE IMAGES
-- ============================================================
CREATE TABLE IF NOT EXISTS place_images (
  id BIGSERIAL PRIMARY KEY,
  place_id BIGINT NOT NULL REFERENCES places(id) ON DELETE CASCADE,
  url TEXT NOT NULL,
  is_cover BOOLEAN NOT NULL DEFAULT FALSE,
  uploaded_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS place_images_place_idx ON place_images (place_id);

-- ============================================================
-- REVIEWS
-- ============================================================
CREATE TABLE IF NOT EXISTS reviews (
  id BIGSERIAL PRIMARY KEY,
  place_id BIGINT NOT NULL REFERENCES places(id) ON DELETE CASCADE,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  rating SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (place_id, user_id)
);

CREATE INDEX IF NOT EXISTS reviews_place_idx ON reviews (place_id);

-- ============================================================
-- FAVORITES
-- ============================================================
CREATE TABLE IF NOT EXISTS favorites (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  place_id BIGINT NOT NULL REFERENCES places(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, place_id)
);

-- ============================================================
-- CONTRIBUTIONS (CTV/User submissions awaiting moderation)
-- ============================================================
CREATE TABLE IF NOT EXISTS contributions (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  place_id BIGINT REFERENCES places(id) ON DELETE SET NULL,
  type TEXT NOT NULL CHECK (type IN (
    'CREATE_PLACE', 'UPDATE_PLACE', 'ADD_PHOTO', 'FIX_LOCATION',
    'UPDATE_HOURS', 'UPDATE_PRICE', 'REPORT_CLOSED', 'REPORT_WRONG_INFO',
    'REPORT_FLOOD', 'REPORT_ROAD_CLOSURE', 'REPORT_ALERT'
  )),
  status TEXT NOT NULL DEFAULT 'PENDING'
    CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED')),
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  reject_reason TEXT,
  reviewed_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS contributions_user_idx ON contributions (user_id);
CREATE INDEX IF NOT EXISTS contributions_status_idx ON contributions (status);
CREATE INDEX IF NOT EXISTS contributions_place_idx ON contributions (place_id);

-- Existing production databases already have the original CHECK constraint,
-- so recreate it explicitly when adding live road-status contribution types.
ALTER TABLE contributions
  DROP CONSTRAINT IF EXISTS contributions_type_check;

ALTER TABLE contributions
  ADD CONSTRAINT contributions_type_check
  CHECK (type IN (
    'CREATE_PLACE', 'UPDATE_PLACE', 'ADD_PHOTO', 'FIX_LOCATION',
    'UPDATE_HOURS', 'UPDATE_PRICE', 'REPORT_CLOSED', 'REPORT_WRONG_INFO',
    'REPORT_FLOOD', 'REPORT_ROAD_CLOSURE', 'REPORT_ALERT'
  ));

-- One user gets one current vote per live road-status report. Re-submitting
-- updates the verdict instead of inflating the confirmation total.
CREATE TABLE IF NOT EXISTS road_status_confirmations (
  id BIGSERIAL PRIMARY KEY,
  contribution_id BIGINT NOT NULL REFERENCES contributions(id) ON DELETE CASCADE,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  verdict TEXT NOT NULL CHECK (verdict IN ('STILL_ACTIVE', 'RESOLVED')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (contribution_id, user_id)
);

CREATE INDEX IF NOT EXISTS road_status_confirmations_report_idx
  ON road_status_confirmations (contribution_id, updated_at DESC);

CREATE INDEX IF NOT EXISTS road_status_confirmations_user_idx
  ON road_status_confirmations (user_id, updated_at DESC);

-- ============================================================
-- CONTRIBUTION CHANGES (field-level diff, mainly for UPDATE_* types)
-- ============================================================
CREATE TABLE IF NOT EXISTS contribution_changes (
  id BIGSERIAL PRIMARY KEY,
  contribution_id BIGINT NOT NULL REFERENCES contributions(id) ON DELETE CASCADE,
  field TEXT NOT NULL,
  old_value TEXT,
  new_value TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS contribution_changes_contribution_idx ON contribution_changes (contribution_id);

-- ============================================================
-- POINTS LEDGER (source of truth for a user's points)
-- ============================================================
CREATE TABLE IF NOT EXISTS points_transactions (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  contribution_id BIGINT REFERENCES contributions(id) ON DELETE SET NULL,
  amount INTEGER NOT NULL,
  reason TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS points_transactions_user_idx ON points_transactions (user_id);

-- ============================================================
-- BADGES
-- ============================================================
CREATE TABLE IF NOT EXISTS badges (
  id SERIAL PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  description TEXT,
  icon TEXT,
  criteria JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS user_badges (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  badge_id INTEGER NOT NULL REFERENCES badges(id) ON DELETE CASCADE,
  awarded_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, badge_id)
);

CREATE INDEX IF NOT EXISTS user_badges_user_idx ON user_badges (user_id);


-- ============================================================
-- MAP FEATURES (editable local data layers)
-- ============================================================
CREATE TABLE IF NOT EXISTS map_features (
  id BIGSERIAL PRIMARY KEY,
  layer_type TEXT NOT NULL CHECK (layer_type IN (
    'ROAD', 'TERRAIN', 'WATER', 'BUILDING', 'LANDMARK',
    'FLOOD', 'ROAD_CLOSURE', 'ALERT', 'PLANNING', 'EVENT'
  )),
  name TEXT,
  geometry GEOMETRY(Geometry, 4326) NOT NULL,
  properties JSONB NOT NULL DEFAULT '{}'::jsonb,
  severity TEXT CHECK (severity IS NULL OR severity IN ('INFO', 'LOW', 'MEDIUM', 'HIGH', 'CRITICAL')),
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'DRAFT', 'ARCHIVED')),
  valid_from TIMESTAMPTZ,
  valid_until TIMESTAMPTZ,
  created_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
  updated_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS map_features_geometry_idx ON map_features USING GIST (geometry);
CREATE INDEX IF NOT EXISTS map_features_layer_type_idx ON map_features (layer_type);
CREATE INDEX IF NOT EXISTS map_features_status_idx ON map_features (status);
CREATE INDEX IF NOT EXISTS map_features_validity_idx ON map_features (valid_from, valid_until);


-- ============================================================
-- STORAGE METADATA FOR MANAGED PLACE IMAGES
-- ============================================================
ALTER TABLE place_images
  ADD COLUMN IF NOT EXISTS storage_provider TEXT,
  ADD COLUMN IF NOT EXISTS storage_public_id TEXT,
  ADD COLUMN IF NOT EXISTS storage_asset_folder TEXT,
  ADD COLUMN IF NOT EXISTS thumbnail_url TEXT,
  ADD COLUMN IF NOT EXISTS card_url TEXT;

-- Old data could contain more than one cover because each photo contribution
-- used to mark its first image as cover. Keep the oldest cover and normalize
-- the rest before enforcing the invariant.
WITH ranked_covers AS (
  SELECT
    id,
    ROW_NUMBER() OVER (PARTITION BY place_id ORDER BY id ASC) AS rn
  FROM place_images
  WHERE is_cover = TRUE
)
UPDATE place_images
SET is_cover = FALSE
WHERE id IN (
  SELECT id FROM ranked_covers WHERE rn > 1
);

CREATE UNIQUE INDEX IF NOT EXISTS place_images_single_cover_idx
  ON place_images (place_id)
  WHERE is_cover = TRUE;

CREATE INDEX IF NOT EXISTS favorites_user_idx ON favorites (user_id);
CREATE INDEX IF NOT EXISTS reviews_user_idx ON reviews (user_id);

-- ============================================================
-- USER NOTIFICATIONS
-- ============================================================
CREATE TABLE IF NOT EXISTS notifications (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  data JSONB NOT NULL DEFAULT '{}'::jsonb,
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS notifications_user_created_idx
  ON notifications (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS notifications_user_unread_idx
  ON notifications (user_id, read_at)
  WHERE read_at IS NULL;


-- ============================================================
-- HOMEPAGE ADVERTISEMENTS
-- ============================================================
CREATE TABLE IF NOT EXISTS advertisements (
  id BIGSERIAL PRIMARY KEY,
  title TEXT NOT NULL,
  image_url TEXT,
  image_storage_provider TEXT,
  image_storage_public_id TEXT,
  image_storage_filename TEXT,
  target_url TEXT NOT NULL,
  alt_text TEXT,
  status TEXT NOT NULL DEFAULT 'DRAFT'
    CHECK (status IN ('DRAFT', 'ACTIVE', 'ARCHIVED')),
  sort_order INTEGER NOT NULL DEFAULT 0,
  starts_at TIMESTAMPTZ,
  ends_at TIMESTAMPTZ,
  created_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (ends_at IS NULL OR starts_at IS NULL OR ends_at >= starts_at)
);

CREATE INDEX IF NOT EXISTS advertisements_public_idx
  ON advertisements (status, sort_order, starts_at, ends_at);

CREATE TABLE IF NOT EXISTS ad_daily_hides (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  hide_date DATE NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, hide_date)
);

CREATE INDEX IF NOT EXISTS ad_daily_hides_user_date_idx
  ON ad_daily_hides (user_id, hide_date DESC);


-- ============================================================
-- USER ACCOUNT STATUS + SPENDABLE POINTS WALLET
-- ============================================================
ALTER TABLE users
  ADD COLUMN IF NOT EXISTS account_status TEXT,
  ADD COLUMN IF NOT EXISTS points_balance INTEGER;

UPDATE users
SET account_status = 'ACTIVE'
WHERE account_status IS NULL;

UPDATE users
SET points_balance = points_total
WHERE points_balance IS NULL;

ALTER TABLE users
  ALTER COLUMN account_status SET DEFAULT 'ACTIVE',
  ALTER COLUMN account_status SET NOT NULL,
  ALTER COLUMN points_balance SET DEFAULT 0,
  ALTER COLUMN points_balance SET NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'users_account_status_check'
  ) THEN
    ALTER TABLE users
      ADD CONSTRAINT users_account_status_check
      CHECK (account_status IN ('ACTIVE', 'SUSPENDED'));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS users_account_status_idx
  ON users (account_status);

-- ============================================================
-- PARTNER PLACES
-- A partner profile is attached to an existing Hola Maps place.
-- ============================================================
CREATE TABLE IF NOT EXISTS place_partners (
  id BIGSERIAL PRIMARY KEY,
  place_id BIGINT NOT NULL UNIQUE REFERENCES places(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'PENDING'
    CHECK (status IN ('PENDING', 'ACTIVE', 'PAUSED', 'ENDED')),
  partner_name TEXT,
  contact_name TEXT,
  contact_phone TEXT,
  contact_email TEXT,
  note TEXT,
  joined_at TIMESTAMPTZ,
  created_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
  updated_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS place_partners_status_idx
  ON place_partners (status);

-- ============================================================
-- REWARD / VOUCHER CAMPAIGNS
-- ============================================================
CREATE TABLE IF NOT EXISTS voucher_campaigns (
  id BIGSERIAL PRIMARY KEY,
  partner_id BIGINT NOT NULL REFERENCES place_partners(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT,
  voucher_value_text TEXT,
  terms TEXT,
  points_cost INTEGER NOT NULL CHECK (points_cost > 0),
  quantity_total INTEGER CHECK (quantity_total IS NULL OR quantity_total >= 0),
  quantity_redeemed INTEGER NOT NULL DEFAULT 0 CHECK (quantity_redeemed >= 0),
  max_per_user INTEGER NOT NULL DEFAULT 1 CHECK (max_per_user > 0),
  status TEXT NOT NULL DEFAULT 'DRAFT'
    CHECK (status IN ('DRAFT', 'ACTIVE', 'PAUSED', 'ENDED')),
  starts_at TIMESTAMPTZ,
  ends_at TIMESTAMPTZ,
  created_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
  updated_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (ends_at IS NULL OR starts_at IS NULL OR ends_at >= starts_at)
);

CREATE INDEX IF NOT EXISTS voucher_campaigns_public_idx
  ON voucher_campaigns (status, starts_at, ends_at);

CREATE INDEX IF NOT EXISTS voucher_campaigns_partner_idx
  ON voucher_campaigns (partner_id);

-- ============================================================
-- VOUCHER REDEMPTIONS
-- ============================================================
CREATE TABLE IF NOT EXISTS voucher_redemptions (
  id BIGSERIAL PRIMARY KEY,
  campaign_id BIGINT NOT NULL REFERENCES voucher_campaigns(id) ON DELETE RESTRICT,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  code TEXT NOT NULL UNIQUE,
  points_spent INTEGER NOT NULL CHECK (points_spent > 0),
  status TEXT NOT NULL DEFAULT 'ISSUED'
    CHECK (status IN ('ISSUED', 'REDEEMED', 'CANCELLED', 'EXPIRED')),
  redeemed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS voucher_redemptions_user_idx
  ON voucher_redemptions (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS voucher_redemptions_campaign_idx
  ON voucher_redemptions (campaign_id, created_at DESC);


-- ============================================================
-- BUSINESS CLAIMS / PLACE MANAGERS
-- ============================================================
CREATE TABLE IF NOT EXISTS place_claims (
  id BIGSERIAL PRIMARY KEY,
  place_id BIGINT NOT NULL REFERENCES places(id) ON DELETE CASCADE,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  business_name TEXT,
  contact_phone TEXT,
  proof_note TEXT,
  status TEXT NOT NULL DEFAULT 'PENDING'
    CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED')),
  reviewed_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
  reviewed_at TIMESTAMPTZ,
  review_note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS place_claims_place_idx
  ON place_claims (place_id, created_at DESC);

CREATE INDEX IF NOT EXISTS place_claims_user_idx
  ON place_claims (user_id, created_at DESC);

CREATE UNIQUE INDEX IF NOT EXISTS place_claims_pending_unique
  ON place_claims (place_id, user_id)
  WHERE status = 'PENDING';

CREATE TABLE IF NOT EXISTS place_managers (
  id BIGSERIAL PRIMARY KEY,
  place_id BIGINT NOT NULL REFERENCES places(id) ON DELETE CASCADE,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'OWNER'
    CHECK (role IN ('OWNER', 'MANAGER')),
  created_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (place_id, user_id)
);

CREATE INDEX IF NOT EXISTS place_managers_user_idx
  ON place_managers (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS partner_memberships (
  id BIGSERIAL PRIMARY KEY,
  partner_id BIGINT NOT NULL REFERENCES place_partners(id) ON DELETE CASCADE,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'OWNER'
    CHECK (role IN ('OWNER', 'STAFF')),
  status TEXT NOT NULL DEFAULT 'ACTIVE'
    CHECK (status IN ('ACTIVE', 'INACTIVE')),
  created_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (partner_id, user_id)
);

CREATE INDEX IF NOT EXISTS partner_memberships_user_idx
  ON partner_memberships (user_id, status);

-- ============================================================
-- COMMUNITY MISSIONS / CAMPAIGNS
-- ============================================================
CREATE TABLE IF NOT EXISTS missions (
  id BIGSERIAL PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT,
  status TEXT NOT NULL DEFAULT 'DRAFT'
    CHECK (status IN ('DRAFT', 'ACTIVE', 'PAUSED', 'ENDED')),
  contribution_types TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  target_count INTEGER NOT NULL DEFAULT 1 CHECK (target_count > 0),
  bonus_points INTEGER NOT NULL DEFAULT 0 CHECK (bonus_points >= 0),
  completion_bonus INTEGER NOT NULL DEFAULT 0 CHECK (completion_bonus >= 0),
  starts_at TIMESTAMPTZ,
  ends_at TIMESTAMPTZ,
  created_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
  updated_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (ends_at IS NULL OR starts_at IS NULL OR ends_at >= starts_at)
);

CREATE INDEX IF NOT EXISTS missions_active_idx
  ON missions (status, starts_at, ends_at);

CREATE TABLE IF NOT EXISTS mission_contributions (
  id BIGSERIAL PRIMARY KEY,
  mission_id BIGINT NOT NULL REFERENCES missions(id) ON DELETE CASCADE,
  contribution_id BIGINT NOT NULL REFERENCES contributions(id) ON DELETE CASCADE,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  bonus_points_awarded INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (mission_id, contribution_id)
);

CREATE INDEX IF NOT EXISTS mission_contributions_user_idx
  ON mission_contributions (user_id, mission_id, created_at DESC);

CREATE TABLE IF NOT EXISTS mission_completions (
  id BIGSERIAL PRIMARY KEY,
  mission_id BIGINT NOT NULL REFERENCES missions(id) ON DELETE CASCADE,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  points_awarded INTEGER NOT NULL DEFAULT 0,
  completed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (mission_id, user_id)
);

-- ============================================================
-- AUDIT LOG
-- ============================================================
CREATE TABLE IF NOT EXISTS audit_logs (
  id BIGSERIAL PRIMARY KEY,
  actor_user_id BIGINT REFERENCES users(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  ip_address TEXT,
  user_agent TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS audit_logs_created_idx
  ON audit_logs (created_at DESC);

CREATE INDEX IF NOT EXISTS audit_logs_actor_idx
  ON audit_logs (actor_user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS audit_logs_entity_idx
  ON audit_logs (entity_type, entity_id, created_at DESC);


-- ============================================================
-- Brand assets & runtime branding settings
-- ============================================================
CREATE TABLE IF NOT EXISTS brand_assets (
  id BIGSERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  asset_type TEXT NOT NULL CHECK (asset_type IN ('LOGO', 'FAVICON')),
  url TEXT NOT NULL,
  storage_provider TEXT,
  storage_public_id TEXT,
  storage_filename TEXT,
  width INTEGER,
  height INTEGER,
  created_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS brand_assets_type_created_idx
  ON brand_assets (asset_type, created_at DESC);

CREATE TABLE IF NOT EXISTS brand_settings (
  id SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  header_logo_asset_id BIGINT REFERENCES brand_assets(id) ON DELETE SET NULL,
  compact_logo_asset_id BIGINT REFERENCES brand_assets(id) ON DELETE SET NULL,
  footer_logo_asset_id BIGINT REFERENCES brand_assets(id) ON DELETE SET NULL,
  favicon_asset_id BIGINT REFERENCES brand_assets(id) ON DELETE SET NULL,
  header_logo_desktop_width INTEGER NOT NULL DEFAULT 198
    CHECK (header_logo_desktop_width BETWEEN 60 AND 420),
  header_logo_mobile_width INTEGER NOT NULL DEFAULT 154
    CHECK (header_logo_mobile_width BETWEEN 50 AND 300),
  header_logo_compact_width INTEGER NOT NULL DEFAULT 38
    CHECK (header_logo_compact_width BETWEEN 24 AND 120),
  footer_logo_desktop_width INTEGER NOT NULL DEFAULT 178
    CHECK (footer_logo_desktop_width BETWEEN 60 AND 420),
  footer_logo_mobile_width INTEGER NOT NULL DEFAULT 154
    CHECK (footer_logo_mobile_width BETWEEN 50 AND 300),
  updated_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO brand_settings (id)
VALUES (1)
ON CONFLICT (id) DO NOTHING;


-- ============================================================
-- PARTNER VOUCHER SCANNER / USAGE HISTORY
-- ============================================================
-- Keep redeemed_at for backward compatibility, while USED is the canonical
-- state for vouchers consumed by a partner.
ALTER TABLE voucher_redemptions
  ADD COLUMN IF NOT EXISTS qr_token TEXT,
  ADD COLUMN IF NOT EXISTS expires_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS used_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS used_by_user_id BIGINT REFERENCES users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS used_partner_id BIGINT REFERENCES place_partners(id) ON DELETE SET NULL;

UPDATE voucher_redemptions
SET qr_token = encode(gen_random_bytes(18), 'hex')
WHERE qr_token IS NULL;

ALTER TABLE voucher_redemptions
  DROP CONSTRAINT IF EXISTS voucher_redemptions_status_check;

UPDATE voucher_redemptions
SET status = 'USED',
    used_at = COALESCE(used_at, redeemed_at)
WHERE status = 'REDEEMED';

ALTER TABLE voucher_redemptions
  ADD CONSTRAINT voucher_redemptions_status_check
  CHECK (status IN ('ISSUED', 'USED', 'REDEEMED', 'CANCELLED', 'EXPIRED'));

CREATE UNIQUE INDEX IF NOT EXISTS voucher_redemptions_qr_token_unique_idx
  ON voucher_redemptions (qr_token)
  WHERE qr_token IS NOT NULL;

CREATE INDEX IF NOT EXISTS voucher_redemptions_status_used_idx
  ON voucher_redemptions (status, used_at DESC);

CREATE INDEX IF NOT EXISTS voucher_redemptions_used_by_idx
  ON voucher_redemptions (used_by_user_id, used_at DESC);

CREATE TABLE IF NOT EXISTS voucher_redemption_events (
  id BIGSERIAL PRIMARY KEY,
  redemption_id BIGINT NOT NULL REFERENCES voucher_redemptions(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL,
  actor_user_id BIGINT REFERENCES users(id) ON DELETE SET NULL,
  partner_id BIGINT REFERENCES place_partners(id) ON DELETE SET NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS voucher_redemption_events_redemption_idx
  ON voucher_redemption_events (redemption_id, created_at DESC);

CREATE INDEX IF NOT EXISTS voucher_redemption_events_partner_idx
  ON voucher_redemption_events (partner_id, created_at DESC);

CREATE INDEX IF NOT EXISTS voucher_redemption_events_actor_idx
  ON voucher_redemption_events (actor_user_id, created_at DESC);


-- ============================================================
-- PARTNER SHIFT / CASHIER OPERATIONS
-- ============================================================
CREATE TABLE IF NOT EXISTS partner_shifts (
  id BIGSERIAL PRIMARY KEY,
  partner_id BIGINT NOT NULL REFERENCES place_partners(id) ON DELETE CASCADE,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'OPEN'
    CHECK (status IN ('OPEN', 'CLOSED')),
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ended_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS partner_shifts_partner_idx
  ON partner_shifts (partner_id, started_at DESC);

CREATE INDEX IF NOT EXISTS partner_shifts_user_idx
  ON partner_shifts (user_id, started_at DESC);

CREATE UNIQUE INDEX IF NOT EXISTS partner_shifts_one_open_per_user_partner_idx
  ON partner_shifts (partner_id, user_id)
  WHERE status = 'OPEN';

ALTER TABLE voucher_redemptions
  ADD COLUMN IF NOT EXISTS used_shift_id BIGINT REFERENCES partner_shifts(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS voucher_redemptions_used_shift_idx
  ON voucher_redemptions (used_shift_id, used_at DESC);



-- ============================================================
-- PARTNER VOUCHER FINANCIAL SETTLEMENT
-- A USED voucher creates a financial receivable for the partner.
-- Financial values are snapshotted on each redemption so future
-- campaign edits never change historical debt.
-- ============================================================
ALTER TABLE voucher_campaigns
  ADD COLUMN IF NOT EXISTS voucher_value_amount BIGINT;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'voucher_campaigns_value_amount_check'
  ) THEN
    ALTER TABLE voucher_campaigns
      ADD CONSTRAINT voucher_campaigns_value_amount_check
      CHECK (voucher_value_amount IS NULL OR voucher_value_amount > 0);
  END IF;
END $$;

-- Best-effort backfill for existing labels such as "Giảm 50.000đ".
-- New campaigns should always set voucher_value_amount explicitly.
UPDATE voucher_campaigns
SET voucher_value_amount = NULLIF(
  regexp_replace(
    substring(voucher_value_text from '([0-9][0-9\., ]*)'),
    '[^0-9]',
    '',
    'g'
  ),
  ''
)::BIGINT
WHERE voucher_value_amount IS NULL
  AND voucher_value_text IS NOT NULL
  AND voucher_value_text ~ '[0-9]';

ALTER TABLE voucher_redemptions
  ADD COLUMN IF NOT EXISTS voucher_face_value_amount BIGINT,
  ADD COLUMN IF NOT EXISTS customer_discount_amount BIGINT,
  ADD COLUMN IF NOT EXISTS partner_receivable_amount BIGINT,
  ADD COLUMN IF NOT EXISTS hola_payable_amount BIGINT,
  ADD COLUMN IF NOT EXISTS settlement_status TEXT;

ALTER TABLE voucher_redemptions
  DROP CONSTRAINT IF EXISTS voucher_redemptions_financial_amounts_check;

ALTER TABLE voucher_redemptions
  ADD CONSTRAINT voucher_redemptions_financial_amounts_check
  CHECK (
    (voucher_face_value_amount IS NULL OR voucher_face_value_amount > 0)
    AND (customer_discount_amount IS NULL OR customer_discount_amount > 0)
    AND (partner_receivable_amount IS NULL OR partner_receivable_amount > 0)
    AND (hola_payable_amount IS NULL OR hola_payable_amount > 0)
  );

ALTER TABLE voucher_redemptions
  DROP CONSTRAINT IF EXISTS voucher_redemptions_settlement_status_check;

ALTER TABLE voucher_redemptions
  ADD CONSTRAINT voucher_redemptions_settlement_status_check
  CHECK (
    settlement_status IS NULL
    OR settlement_status IN ('UNPAID', 'PROCESSING', 'PAID', 'VOID')
  );

CREATE TABLE IF NOT EXISTS partner_settlement_batches (
  id BIGSERIAL PRIMARY KEY,
  partner_id BIGINT NOT NULL REFERENCES place_partners(id) ON DELETE RESTRICT,
  status TEXT NOT NULL DEFAULT 'PROCESSING'
    CHECK (status IN ('PROCESSING', 'PAID', 'CANCELLED')),
  voucher_count INTEGER NOT NULL DEFAULT 0 CHECK (voucher_count >= 0),
  amount_total BIGINT NOT NULL DEFAULT 0 CHECK (amount_total >= 0),
  period_from TIMESTAMPTZ,
  period_to TIMESTAMPTZ,
  note TEXT,
  created_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
  paid_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  paid_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE voucher_redemptions
  ADD COLUMN IF NOT EXISTS settlement_batch_id BIGINT
    REFERENCES partner_settlement_batches(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS partner_settlement_batches_partner_idx
  ON partner_settlement_batches (partner_id, created_at DESC);

CREATE INDEX IF NOT EXISTS partner_settlement_batches_status_idx
  ON partner_settlement_batches (status, created_at DESC);

CREATE INDEX IF NOT EXISTS voucher_redemptions_settlement_idx
  ON voucher_redemptions (settlement_status, used_partner_id, used_at DESC);

CREATE INDEX IF NOT EXISTS voucher_redemptions_settlement_batch_idx
  ON voucher_redemptions (settlement_batch_id);

-- Freeze the current campaign face value for every voucher that already exists.
-- This also protects still-ISSUED legacy vouchers from later campaign edits.
UPDATE voucher_redemptions vr
SET voucher_face_value_amount = COALESCE(vr.voucher_face_value_amount, vc.voucher_value_amount)
FROM voucher_campaigns vc
WHERE vr.campaign_id = vc.id
  AND vr.voucher_face_value_amount IS NULL
  AND vc.voucher_value_amount IS NOT NULL;

-- Preserve accounting for vouchers already used before this migration.
UPDATE voucher_redemptions vr
SET customer_discount_amount = COALESCE(vr.customer_discount_amount, vr.voucher_face_value_amount, vc.voucher_value_amount),
    partner_receivable_amount = COALESCE(vr.partner_receivable_amount, vr.voucher_face_value_amount, vc.voucher_value_amount),
    hola_payable_amount = COALESCE(vr.hola_payable_amount, vr.voucher_face_value_amount, vc.voucher_value_amount),
    settlement_status = COALESCE(vr.settlement_status, 'UNPAID')
FROM voucher_campaigns vc
WHERE vr.campaign_id = vc.id
  AND vr.status IN ('USED', 'REDEEMED')
  AND COALESCE(vr.voucher_face_value_amount, vc.voucher_value_amount) IS NOT NULL;


-- ============================================================
-- EXTERNAL PLACE IMPORTS (OVERTURE / OSM staging)
-- ============================================================
ALTER TABLE places
  ADD COLUMN IF NOT EXISTS external_source TEXT,
  ADD COLUMN IF NOT EXISTS external_id TEXT,
  ADD COLUMN IF NOT EXISTS source_confidence NUMERIC(5,4),
  ADD COLUMN IF NOT EXISTS last_source_sync_at TIMESTAMPTZ;

ALTER TABLE places
  DROP CONSTRAINT IF EXISTS places_source_check;

ALTER TABLE places
  ADD CONSTRAINT places_source_check
  CHECK (source IN ('ADMIN', 'CTV', 'USER', 'OVERTURE', 'OSM'));

CREATE UNIQUE INDEX IF NOT EXISTS places_external_source_id_uidx
  ON places (external_source, external_id)
  WHERE external_source IS NOT NULL AND external_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS imported_places (
  id BIGSERIAL PRIMARY KEY,
  source TEXT NOT NULL CHECK (source IN ('OVERTURE', 'OSM','LICENSED_FEED')),
  external_id TEXT NOT NULL,
  name TEXT NOT NULL,
  basic_category TEXT,
  taxonomy_primary TEXT,
  taxonomy_hierarchy JSONB NOT NULL DEFAULT '[]'::jsonb,
  mapped_category_slug TEXT,
  address TEXT,
  phone TEXT,
  website TEXT,
  location GEOMETRY(Point, 4326) NOT NULL,
  confidence NUMERIC(5,4),
  operating_status TEXT,
  raw_payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  duplicate_of_place_id BIGINT REFERENCES places(id) ON DELETE SET NULL,
  import_status TEXT NOT NULL DEFAULT 'NEW'
    CHECK (import_status IN ('NEW', 'REVIEW', 'DUPLICATE', 'APPROVED', 'REJECTED')),
  approved_place_id BIGINT REFERENCES places(id) ON DELETE SET NULL,
  reviewed_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
  reviewed_at TIMESTAMPTZ,
  imported_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (source, external_id)
);

CREATE INDEX IF NOT EXISTS imported_places_location_idx
  ON imported_places USING GIST (location);

CREATE INDEX IF NOT EXISTS imported_places_status_confidence_idx
  ON imported_places (import_status, confidence DESC, imported_at DESC);

CREATE INDEX IF NOT EXISTS imported_places_category_idx
  ON imported_places (mapped_category_slug, import_status);

CREATE INDEX IF NOT EXISTS imported_places_duplicate_idx
  ON imported_places (duplicate_of_place_id)
  WHERE duplicate_of_place_id IS NOT NULL;


-- ============================================================
-- PLACE IMPORT RUN HISTORY / BACKGROUND SCANS
-- ============================================================
CREATE TABLE IF NOT EXISTS place_import_runs (
  id BIGSERIAL PRIMARY KEY,
  source TEXT NOT NULL DEFAULT 'OVERTURE'
    CHECK (source IN ('OVERTURE','OSM','LICENSED_FEED')),
  status TEXT NOT NULL DEFAULT 'QUEUED'
    CHECK (status IN ('QUEUED', 'RUNNING', 'SUCCESS', 'FAILED')),
  bbox TEXT NOT NULL,
  min_confidence NUMERIC(5,4) NOT NULL DEFAULT 0.55,
  received_count INTEGER NOT NULL DEFAULT 0,
  staged_count INTEGER NOT NULL DEFAULT 0,
  new_count INTEGER NOT NULL DEFAULT 0,
  review_count INTEGER NOT NULL DEFAULT 0,
  duplicate_count INTEGER NOT NULL DEFAULT 0,
  skipped_count INTEGER NOT NULL DEFAULT 0,
  started_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
  started_at TIMESTAMPTZ,
  finished_at TIMESTAMPTZ,
  error_message TEXT,
  log_excerpt TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS place_import_runs_created_idx
  ON place_import_runs (created_at DESC);

CREATE UNIQUE INDEX IF NOT EXISTS place_import_runs_one_active_source_uidx
  ON place_import_runs (source)
  WHERE status IN ('QUEUED', 'RUNNING');


-- ============================================================
-- HOLA MAPS DEVELOPER API
-- Public integration management, client keys, endpoint policy & usage logs.
-- ============================================================
CREATE TABLE IF NOT EXISTS developer_api_settings (
  id SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  access_mode TEXT NOT NULL DEFAULT 'OPEN'
    CHECK (access_mode IN ('OPEN', 'PARTNER')),
  docs_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  updated_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO developer_api_settings (id, enabled, access_mode, docs_enabled)
VALUES (1, TRUE, 'OPEN', TRUE)
ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS developer_api_clients (
  id BIGSERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'ACTIVE'
    CHECK (status IN ('ACTIVE', 'PAUSED')),
  allowed_origins TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  permissions TEXT[] NOT NULL DEFAULT ARRAY['*']::TEXT[],
  rate_limit_per_minute INTEGER NOT NULL DEFAULT 300
    CHECK (rate_limit_per_minute BETWEEN 30 AND 600),
  note TEXT,
  created_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
  updated_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS developer_api_clients_status_idx
  ON developer_api_clients (status, created_at DESC);

CREATE TABLE IF NOT EXISTS developer_api_keys (
  id BIGSERIAL PRIMARY KEY,
  client_id BIGINT NOT NULL REFERENCES developer_api_clients(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  key_hash TEXT NOT NULL UNIQUE,
  key_prefix TEXT NOT NULL,
  key_last4 TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'ACTIVE'
    CHECK (status IN ('ACTIVE', 'REVOKED')),
  last_used_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ,
  created_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS developer_api_keys_client_idx
  ON developer_api_keys (client_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS developer_api_keys_hash_idx
  ON developer_api_keys (key_hash);

CREATE TABLE IF NOT EXISTS developer_api_endpoints (
  endpoint_key TEXT PRIMARY KEY,
  method TEXT NOT NULL DEFAULT 'GET',
  path_template TEXT NOT NULL,
  label TEXT NOT NULL,
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  requires_key BOOLEAN NOT NULL DEFAULT FALSE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  updated_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO developer_api_endpoints
  (endpoint_key, method, path_template, label, enabled, requires_key, sort_order)
VALUES
  ('meta', 'GET', '/meta', 'Thông tin API', TRUE, FALSE, 10),
  ('openapi', 'GET', '/openapi.json', 'OpenAPI schema', TRUE, FALSE, 20),
  ('categories', 'GET', '/categories', 'Danh mục', TRUE, FALSE, 30),
  ('places.list', 'GET', '/places', 'Danh sách & tìm kiếm địa điểm', TRUE, FALSE, 40),
  ('places.bounds', 'GET', '/places/bounds', 'Địa điểm theo vùng bản đồ', TRUE, FALSE, 50),
  ('places.geojson', 'GET', '/places/geojson', 'GeoJSON địa điểm', TRUE, FALSE, 60),
  ('places.nearby', 'GET', '/places/nearby', 'Địa điểm lân cận', TRUE, FALSE, 70),
  ('places.detail', 'GET', '/places/:id', 'Chi tiết địa điểm theo ID', TRUE, FALSE, 80),
  ('places.slug', 'GET', '/places/slug/:slug', 'Chi tiết địa điểm theo slug', TRUE, FALSE, 90)
ON CONFLICT (endpoint_key) DO UPDATE
SET method = EXCLUDED.method,
    path_template = EXCLUDED.path_template,
    label = EXCLUDED.label,
    sort_order = EXCLUDED.sort_order;

CREATE TABLE IF NOT EXISTS developer_api_usage_logs (
  id BIGSERIAL PRIMARY KEY,
  client_id BIGINT REFERENCES developer_api_clients(id) ON DELETE SET NULL,
  key_id BIGINT REFERENCES developer_api_keys(id) ON DELETE SET NULL,
  endpoint_key TEXT,
  method TEXT NOT NULL,
  path TEXT NOT NULL,
  status_code INTEGER NOT NULL,
  duration_ms INTEGER NOT NULL DEFAULT 0,
  origin TEXT,
  ip_address TEXT,
  user_agent TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS developer_api_usage_created_idx
  ON developer_api_usage_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS developer_api_usage_client_idx
  ON developer_api_usage_logs (client_id, created_at DESC);
CREATE INDEX IF NOT EXISTS developer_api_usage_endpoint_idx
  ON developer_api_usage_logs (endpoint_key, created_at DESC);
