# HOLA-P1-311.04 — Approved POI directory feeds

A deployment-controlled JSON inbox, not an arbitrary website scraper or remotely configurable URL fetcher. Existing ingestion scheduler and place import history process the files on demand or daily/weekly. Suitable for a licensed data partner, authorized website extractor or CTV export that independently delivers a JSON file. No feed provider has yet been connected.

Configuration: HOLA_POI_FEED_DIR (absolute, operator-owned private directory), HOLA_POI_FEEDS_JSON (up to five source entries: id, file, name, permissionRef, stagingPermissionConfirmed:true). File names must be single .json names, not paths. Deliver complete files by atomic rename; keep permissions restricted. No symlinks, no network reads, max 4 MiB per file/5000 records across a scan. A bad file fails the batch before staging. No arbitrary uploaded URLs, secrets or personal contacts.

File contract (example structure only, not production data):
```json
{
  "version": 1,
  "sourceId": "partner-demo",
  "records": [
    {
      "id": "public-location-id",
      "name": "Example directory entry",
      "categorySlug": "sieu-thi",
      "lat": 21.0268665,
      "lng": 105.51716,
      "address": "Example only",
      "sourceUrl": "https://example.invalid/location"
    }
  ]
}
```

Actual numeric coordinates in service area and public non-housing category required. Missing coordinates/invalid categories stay out of the POI queue; discovery source links can still be examined separately. No fake confidence, no copied phone/website/image fields. Stable provider ID plus record ID, minimal permission/source metadata and existing public-POI duplicate matching. Rescans preserve reviewer edits and terminal decisions, refresh source payload and last seen time. No auto-closing when an entry is absent.

Admin /admin/place-imports → Nhập danh mục nguồn or source filter; Admin /admin/ingestion → LICENSED_POI_FEEDS, OFF by default, daily, min daily. Shared one-hour cooldown. Existing moderation; LICENSED_FEED staging only, cannot be published until separate explicit distribution approval; Overture remains the only import source eligible for existing approval. Existing independent Admin/CTV verified contributions can still be submitted through normal workflow. Permission reference is not a substitute for actual rights review.

Migration 420 extended before merge; run isolated PG16/PostGIS upgrade/replay and E2E. No actual feed, operator configuration, production migration or external fetch performed. Direct authorized website/partner API connectors, public distribution and source-change verification remain next phases.


## Website source extension
See [approved website connector](POI_APPROVED_WEBSITE_V1.md) for exact pre-authorized pages and structured extraction; local-file feeds remain compatible. See [deployment checklist](POI_DEPLOYMENT_CHECKLIST.md) before main/VPS.
