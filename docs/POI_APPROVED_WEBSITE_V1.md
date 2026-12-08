# HOLA-P1-311.04–05 — Approved website connector and structured extraction

The existing LICENSED_POI_FEEDS scheduler can now read a registered list of exact public HTTPS pages instead of a JSON file. No migration addition or new background queue. No search result is fetched automatically. Operator verifies terms, written permission covering crawl/staging, and robots restrictions for every exact registered page before enablement; recheck permission/robots if policies change. No live site is preconfigured. This is a limited structured-data adapter, not a general recursive crawler or LLM extractor.

Example registry shape (placeholder only; do not activate without actual permission):

```json
[
  {
    "id": "approved-site",
    "name": "Example approved directory",
    "permissionRef": "agreement-reference",
    "stagingPermissionConfirmed": true,
    "crawlPermissionConfirmed": true,
    "robotsReviewed": true,
    "pages": [
      "https://example.org/public-location"
    ]
  }
]
```

Set HOLA_POI_FEEDS_JSON in backend environment. Up to 5 total sources, 10 exact pages total, same hostname per website source. JSON_FILE entries remain compatible. For sites, no HOLA_POI_FEED_DIR needed. Admin → Auto Ingestion → LICENSED_POI_FEEDS (disabled by default; daily minimum). Use existing manual "Nhập danh mục nguồn" action and scan history. Confirm source status in discovery panel.

Security: HTTPS only, no credentials/query/fragment/port, DNS A resolution with timeout, block non-public IPv4 and mixed private/public answers, pin connection address and verify hostname TLS, no redirect/auth/cookies/JS/proxy/subresources, 12s request deadline, 1 MiB HTML limit, sequential requests with delay. Operator network egress firewall remains required defense-in-depth. Review exact page robots rules manually; connector does not itself implement a robots parser. Fail closed on blocked/non-200 responses, oversized HTML or transport failure. No captcha or access restriction bypass.

Extract supported Schema.org JSON-LD public physical POI types (Store, GroceryStore, Restaurant, CafeOrCoffeeShop, School, Pharmacy, etc.). Explicitly exclude housing, people, products and generic ambiguous types. Only name, category, address, geo and source provenance; no contact/photo/raw HTML storage. Require actual source-supplied numeric coordinates inside service area before staging; missing/ambiguous coordinates are skipped (never use commune centers). A source-reported point is not independently verified. Multiple entities require stable @id, otherwise single-page identity is stable. No model calls or AI key yet; unsupported unstructured HTML needs a separate extractor/review workflow. Results remain staging-only; no auto-publication, no copying Google Maps.

Before main/deploy: see docs/POI_DEPLOYMENT_CHECKLIST.md. Actual source authorization, VPS config, end-to-end scan, geocoding/coordinate verification and public distribution policy remain operator acceptance.
