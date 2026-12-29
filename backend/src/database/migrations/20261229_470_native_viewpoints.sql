-- Native editorial viewpoints are deliberately isolated from HALO sync and POIs.
CREATE TABLE IF NOT EXISTS native_viewpoints (
  id UUID PRIMARY KEY,
  title TEXT NOT NULL CHECK (length(btrim(title)) BETWEEN 1 AND 200),
  address TEXT NOT NULL DEFAULT '',
  caption TEXT NOT NULL DEFAULT '',
  author TEXT NOT NULL DEFAULT '',
  taken_on DATE,
  rights_evidence TEXT NOT NULL DEFAULT '',
  location GEOMETRY(Point,4326),
  status TEXT NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT','PUBLISHED','HIDDEN')),
  version INTEGER NOT NULL DEFAULT 1 CHECK (version > 0),
  created_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
  updated_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
  published_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (status <> 'PUBLISHED' OR (location IS NOT NULL AND btrim(author) <> '' AND btrim(rights_evidence) <> '' AND published_at IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS native_viewpoints_location_idx ON native_viewpoints USING GIST(location) WHERE status='PUBLISHED';
CREATE INDEX IF NOT EXISTS native_viewpoints_updated_idx ON native_viewpoints(updated_at DESC,id);

-- Only sanitized WebP bytes. No public disk/cloud URLs for unpublished photos.
CREATE TABLE IF NOT EXISTS native_viewpoint_images (
  id UUID PRIMARY KEY,
  viewpoint_id UUID NOT NULL REFERENCES native_viewpoints(id) ON DELETE CASCADE,
  image_bytes BYTEA NOT NULL CHECK (octet_length(image_bytes) BETWEEN 16 AND 2097152),
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS native_viewpoint_images_order_idx ON native_viewpoint_images(viewpoint_id,sort_order,created_at,id);
