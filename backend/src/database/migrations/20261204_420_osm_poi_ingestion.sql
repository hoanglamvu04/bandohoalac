-- Replay-safe extension. OSM source starts disabled and stages only.
ALTER TABLE place_import_runs DROP CONSTRAINT IF EXISTS place_import_runs_source_check;
ALTER TABLE place_import_runs ADD CONSTRAINT place_import_runs_source_check CHECK (source IN ('OVERTURE','OSM','LICENSED_FEED'));
INSERT INTO data_sources(source_key,name,source_kind,collection_mode,enabled,schedule_minutes,confidence_floor,auto_publish_threshold,config,policy,next_run_at)
VALUES('OSM_PLACES','OpenStreetMap POI','PLACE','SCHEDULED',FALSE,10080,NULL,NULL,'{"mode":"STAGING"}'::jsonb,'{"license":"ODbL-1.0","publication":"STAGING_ONLY","licenseReviewRequired":true}'::jsonb,NULL)
ON CONFLICT(source_key) DO NOTHING;

-- This migration has not shipped; expand both staging constraints in one replay-safe step.
ALTER TABLE imported_places DROP CONSTRAINT IF EXISTS imported_places_source_check;
ALTER TABLE imported_places ADD CONSTRAINT imported_places_source_check CHECK (source IN ('OVERTURE','OSM','LICENSED_FEED'));
INSERT INTO data_sources(source_key,name,source_kind,collection_mode,enabled,schedule_minutes,confidence_floor,auto_publish_threshold,config,policy,next_run_at)
VALUES('LICENSED_POI_FEEDS','Danh mục POI được cấp quyền','PLACE','SCHEDULED',FALSE,1440,NULL,NULL,'{"mode":"STAGING"}'::jsonb,'{"publication":"STAGING_ONLY","registry":"OPERATOR_CONFIG","requiresStagingPermission":true}'::jsonb,NULL)
ON CONFLICT(source_key) DO NOTHING;
