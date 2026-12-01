-- HOLA-P1-139.02: internal, explicit contact directory, not legal ownership.
-- Additive and replay-safe. No data backfill, inferred links or public DTO changes.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';
CREATE TABLE IF NOT EXISTS housing_admin_contacts (
  id BIGSERIAL PRIMARY KEY,
  display_name TEXT NOT NULL CHECK (char_length(btrim(display_name)) BETWEEN 2 AND 120),
  contact_role TEXT NOT NULL CHECK (contact_role IN ('OWNER','LANDLORD','BROKER','MANAGER','OTHER')),
  phone TEXT CHECK (phone IS NULL OR phone ~ '^[+]?[0-9]{7,15}$'),
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','ARCHIVED')),
  version INTEGER NOT NULL DEFAULT 0 CHECK (version>=0),
  permission_confirmed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (status<>'ARCHIVED' OR phone IS NULL)
);
CREATE INDEX IF NOT EXISTS housing_admin_contacts_role_status_idx
  ON housing_admin_contacts(status,contact_role,id DESC);

CREATE TABLE IF NOT EXISTS housing_admin_contact_links (
  place_id BIGINT NOT NULL REFERENCES housing_listings(place_id) ON DELETE CASCADE,
  contact_id BIGINT NOT NULL REFERENCES housing_admin_contacts(id) ON DELETE RESTRICT,
  linked_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
  linked_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY(place_id,contact_id)
);
CREATE INDEX IF NOT EXISTS housing_admin_contact_links_contact_idx
  ON housing_admin_contact_links(contact_id,place_id);
COMMIT;
