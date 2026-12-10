# HOLA-P1-311 — POI Data Engine V1

Purpose: improve named public POI discovery (markets, supermarkets, schools, health, public services, transport, eateries) in the nine configured product zones using open data with provenance. No Google Maps scraping, fabricated points, fake confidence, housing ads or copied contact data.

## Operation

1. Admin /admin/place-imports → Kiểm toán 9 vùng. Read-only count of public non-housing POIs and staged candidates by zone/source/category/status. The zone names are approximate product coverage, not legal boundaries or proof of completeness. CLI: npm run poi:coverage:audit --prefix backend.
2. Quét OSM starts four sequential bounded Overpass queries for named allowlisted public POIs; shared cooldown based on completion (one hour normally; five minutes after HTTP 502 without Retry-After), at most three starts per rolling hour, per-request timeout, and at most one delayed 20-second retry on HTTP 502 per whole scan. No automatic retry on rate-limit, capacity errors or an explicit Retry-After. All requests must succeed before transactional staging. Node/way/relation IDs and minimal ODbL metadata preserved; way/relation center is approximate, not a verified entrance. No imported phone/website or numerical confidence. Quotas/availability depend on the public Overpass service; use a separately approved regional extract/provider for higher volume.
3. Existing Quét hàng chờ / Overture CLI stays available. Source filter OVERTURE/OSM/ALL, status, search and paging (100 rows). Review OSM source links. Overture high-confidence bulk approval still processes only Overture. Import approval serializes and rechecks nearby published candidates; no automatic merging or overwriting public locations.
4. OSM remains staging-only and cannot be published individually or automatically. Separate approval of ODbL database distribution, attribution and applicable share-alike/access obligations required before public integration. Do not treat scan candidates as verified businesses or create admin copies to evade licensing.
5. Admin /admin/ingestion: OSM_PLACES scheduled source defaults OFF, weekly, minimum daily. Manual single-source scan permitted; run-all skips disabled OSM. Enable only after provider capacity review. The scheduler refreshes staging, not public places; absence from a scan never closes/deletes a place. Existing Overture source policy is retained.

## Licensing

- OSM: © OpenStreetMap contributors, ODbL 1.0, https://www.openstreetmap.org/copyright
- Public Overpass resource guidance: https://dev.overpass-api.de/overpass-doc/en/preface/commons.html
- Overture: check the applicable release/source terms; existing configured policy is not evidence of universal rights.
- Public OSM rollout is a separate task: fulfil applicable obligations across maps (including alternate basemaps), API, data exports and detail pages. No licence compliance certification is implied.

## Acceptance

Migration 420 is a replay-safe constraint expansion and disabled source registration. Test PG16/PostGIS and build/browser/security; check backup/restore and migration plan on staging before approved production migration. Confirm actual results for Chợ Hòa Lạc/T-Mart independently; if missing use independently verified Admin/CTV/community contributions. No data, VPS, seed or production scan is changed by this PR. Cross-source pending candidate linkage, source drift review, authoritative boundaries, category-specific sampling, additional source connectors and actual coverage measurement remain follow-up.


## VPS troubleshooting (HOLA-P1-311.01a)
- Overture `spawn overturemaps ENOENT`: install the official CLI in `/opt/overture-venv` on Ubuntu/Debian: `sudo apt-get install -y python3-venv`, `sudo python3 -m venv /opt/overture-venv`, `sudo /opt/overture-venv/bin/python -m pip install -U overturemaps`, verify `/opt/overture-venv/bin/overturemaps download --help`. Existing CLI resolution auto-discovers that path; no provider API key or new env required. See https://docs.overturemaps.org/getting-data/overturemaps-py/. Check install/storage/permissions on the actual VPS before enabling scheduling.
- OSM HTTP 502 indicates an upstream gateway failure; no data staged on incomplete scans. Retry only after the bounded cooldown; if recurring, pause scans and use a licensed regional extract rather than repeatedly querying public Overpass. No automatic endpoint switching to bypass rate limits.


## Bulk approval consistency (HOLA-P1-311.01b)
List, counter and bulk selection now share the fixed product-zone radius predicate; bulk eligibility also checks existing non-housing category, NEW status, no known duplicate and not closed. Recheck inside approval transaction. Newly discovered duplicates move to DUPLICATE staging only. Admin result shows selected/approved/skipped/failed and safe error codes, not raw DB messages. No migration or changes to existing public places are required.


## Explicit alternate OSM provider (manual only)
The Admin OSM card may select Private.coffee for a manual run after reviewing https://overpass.private.coffee/ (programmatic/commercial use permitted; optimize queries, avoid overuse, meaningful project User-Agent, POST, ODbL attribution, privacy notice). Existing FOSSGIS default and scheduler are unchanged. Only the two fixed HTTPS endpoints are accepted; no user-supplied URL, redirect, automatic endpoint switching, or cooldown bypass. Shared cooldown applies across providers. Availability is best effort, not guaranteed; for persistent failures/high-volume production use a licensed regional extract or dedicated provider. Do not use an alternative to circumvent throttling. No actual provider requests performed by the coding agent.
