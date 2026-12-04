-- Replay-safe extension. OSM source starts disabled and stages only.
ALTER TABLE place_import_runs DROP CONSTRAINT IF EXISTS place_import_runs_source_check;
ALTER TABLE place_import_runs ADD CONSTRAINT place_import_runs_source_check CHECK (source IN ('OVERTURE','OSM'));
INSERT INTO data_sources(source_key,name,source_kind,collection_mode,enabled,schedule_minutes,confidence_floor,auto_publish_threshold,config,policy,next_run_at)
VALUES('OSM_PLACES','OpenStreetMap POI','PLACE','SCHEDULED',FALSE,10080,NULL,NULL,'{"mode":"STAGING"}'::jsonb,'{"license":"ODbL-1.0","publication":"STAGING_ONLY","licenseReviewRequired":true}'::jsonb,NULL)
ON CONFLICT(source_key) DO NOTHING;
