# HOLA-P1-311.02–311.03 — Local source discovery

Continue PR #170 (311.01) before housing acquisition. The fixed 9 product zones × public POI keyword groups generate an ordered search plan from actual published/pending coverage. Zero inventory is a prioritization signal only. No housing, individual-person searches or arbitrary user queries.

Admin /admin/place-imports → Lập kế hoạch tìm nguồn; filter by zone/category and gaps; use Tìm nguồn on one row. Server-side optional Brave Web Search API (human-consumption search), no automatic arbitrary website fetch, no raw response / title / snippet / phone / image persistence; ephemeral source links only, no automatic publishing. Admin/2FA routes with a process-global 4 request/minute cap. Configure provider-side hard spending quotas across processes; enable only after verifying plan terms. Set HOLA_POI_WEB_SEARCH_ENABLED=true and BRAVE_SEARCH_API_KEY in server environment, never frontend/Git. Without a key, the coverage-driven plan works and the search action is disabled. Results are not a licence to republish the websites' data. Verify sources and rights independently before using existing reviewed contribution flow. Search results intentionally are not retained or scheduled until appropriate storage rights and quota are confirmed.

Provider docs: https://api-dashboard.search.brave.com/documentation/services/web-search ; https://brave.com/search/api/ . OSM/Overture ingestion remains the actual scheduled POI collection route; source policy in docs/POI_DATA_ENGINE_V1.md. Next: approved feed connectors and website extraction, location verification, multi-source linkage, source freshness and permitted photos.

No production credentials, external requests, deployment, migration or real POI insertion performed by this change.
