# HOLA-P1-311 — Main merge / VPS configuration checklist

**Bắt buộc nhắc chủ dự án cấu hình API key khi P1-311 được merge main.** This is a handoff requirement, including future AI/coding sessions. Do not claim the provider is connected or enabled until checked.

1. Record actual main SHA, CI/known failures, migration 420 review, staging replay and backup/restore before production migration. Do not deploy or seed automatically.
2. Optional web discovery: create approved Brave Search API subscription, verify plan usage/retention rights and set provider-side hard spending quota. On VPS edit private backend environment (normally /var/www/bandohoalac/backend/.env, confirm actual service cwd/config). Never paste real keys into Git, chat, frontend or logs.

```dotenv
HOLA_POI_WEB_SEARCH_ENABLED=true
BRAVE_SEARCH_API_KEY=
```

Fill the key on VPS. Without key, audit and open-data collection still work; source-link search remains disabled. Brave console: https://api.search.brave.com/app/ .
3. Overture: verify existing OVERTURE_CLI_PATH/executable and source licence. OSM: no API key required for bounded public Overpass, review upstream capacity and ODbL distribution before publishing. OSM publishing stays locked.
4. Licensed catalog/site sources: configure HOLA_POI_FEEDS_JSON with actual authorized sources, HOLA_POI_FEED_DIR for local JSON files, and exact page/permission/robots review for website entries. Never use example rows or credentials. Source remains staging-only.
5. Reload existing backend with updated env using the actual PM2 service/config after approved deploy; verify Admin discovery status, test one search within quota, one import into staging, inspect actual counts and candidate provenance. Do not assume a search result can be copied or published.
6. Current structured extraction requires no AI API key. Future AI/geocoder integrations must add key names and purpose here, default OFF, no invented coordinates.
7. Keep P1-312 housing acquisition deferred until POI acceptance.
