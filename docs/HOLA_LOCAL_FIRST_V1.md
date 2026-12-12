# HOLA LOCAL FIRST — LF01–LF05 initial increment

Goal: accurate food and essential local POIs across nine product zones, not a replacement for a world map.

| Task | Initial change | Acceptance still required |
|---|---|---|
| LF01 | Form accessibility, paste handling, explicit iframe fixture, no-store SEO fixture | Complete CI/E2E and verify iPhone/desktop on actual approved origin |
| LF02 | Existing read-only POI audit: missing photo, address, hours, verification and basic completeness by zone/category | Run actual audit on VPS; sampling and data verification; no fabricated counts |
| LF03 | PR #173 registry + licensed website sources, source-reported hours/skip diagnostics, expanded search terms | Real permitted hosts/URLs, provider quota, staging review; ODbL publication gate remains |
| LF04 | Curated optional subtypes for 8 parent groups | Manual verified assignment, later search/filter integration; existing slugs unchanged |
| LF05 | Admin-recorded food/cafe profile, price range, known/unknown amenities, informational menu and provenance on detail page | Real data, menu verification, end-to-end on VPS; owner editing later |

## Operation
- Admin /admin/place-imports → Kiểm toán 9 vùng. Read-only CLI: `npm run poi:coverage:audit --prefix backend`. Counts are approximate product zones, not legal boundaries or total local businesses; image rows are not proof of authenticity. Basic completeness requires address, hours, photo record and verification within 90 days.
- LF03: configure only genuinely authorized hostnames using HOLA_POI_ADMIN_ALLOWED_HOSTS, see docs/POI_SOURCE_REGISTRY_V2.md. No default live source or web-search spend. For optional discovery, configure Brave Search API key in Admin → Developer API → Nguồn ngoài after verifying terms and hard spending cap. Never put secrets in chat/Git. OSM/licensed website records remain staging-only.
- LF04/LF05: Admin → Địa điểm, choose saved place in supported category. Save main category first, then edit Hồ sơ địa điểm chuyên sâu. Set subtype, source and observation date; food/cafe may record VND per person and menu price per item, known yes/no attributes. Use null for unknown, never zero unless actual price zero. No new public entry, ordering, payment, booking, verification, or automatic imports.
- Migration 20261213_430_local_place_profiles.sql is additive. Before production: review migration plan, backup, pass CI PG tests, then approved owner deployment and migrate; no seed. Existing APIs, categories, location search, housing and partner booking remain independent. Public GET /api/places/:id/local-profile; admin GET/PUT /api/admin/places/:id/local-profile (ADMIN + existing 2FA). New optional endpoint, not external public v1 contract. Private unpublished/demo/out-of-area records are not exposed. Menu price source is one explicitly recorded observation, not a guarantee.
- Next: finish LF01, inspect actual audit and approved source scans, measure data completeness and search demand before LF06–LF15. No whole-map redraw, complete house-number inventory or Street View work now.

No production source counts, scan, backup, deploy or migration were performed by this change. No new dependencies or mandatory paid APIs.
