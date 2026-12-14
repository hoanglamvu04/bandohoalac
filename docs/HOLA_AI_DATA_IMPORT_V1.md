# HOLA AI Data Import V1 — AI01–AI05 / HOLA-P1-314.01

Scope: food, education and local amenities in the existing service area. Admin + existing 2FA. No paid AI API, crawler, remote image fetch, automatic publication or changes to HM9/native housing. Existing OSM/licensed source publication restrictions remain intact.

## Workflow

Admin → Nhập địa điểm hàng loạt → HOLA AI Data Import → Mở nhập JSON. The dashboard card was previously named **Duyệt dữ liệu mới**. Direct URL: [/admin/place-imports](https://maps.dothihoalac.vn/admin/place-imports). ADMIN can also open **HOLA AI Import** from the Quản lý địa điểm header. Paste JSON or select up to 20 JSON files; each document uses the same envelope. Combined limit 100 records, 512 KiB. Preview flags missing information, approximate product zone, suspected matches in native places/source queue/AI queue; stage valid records only. Exact fingerprint (normalized name and rounded coordinates, or name/address/reference for missing coords) is idempotent; existing rows are not overwritten. Suspected matches are advisory, not verified identity. Staging retains incomplete or outside-area leads without making fake markers. This separate AI queue allows nullable coordinates; it does not masquerade as Overture/OSM/licensed feeds.

Select a queued record → Xem & bổ sung → edit JSON and verify sources and coordinates. Review all queue matches, confirm lawful independent evidence, then create a native PENDING draft. Existing nearby place matches block new draft; use existing Admin Places to enrich instead. One record at a time; no auto merge or public change. Category must exist, coordinates within product coverage, observation date valid and all provided facts covered by authorized evidence. User confirmation is recorded; it is not independent legal verification. From created record open existing Admin Places to review and publish explicitly.

## JSON V1

```json
{
  "schemaVersion": 1,
  "places": [{
    "name": "Tên địa điểm thực tế",
    "categorySlug": null,
    "subtype": null,
    "address": null,
    "commune": null,
    "lat": null,
    "lng": null,
    "phone": null,
    "website": null,
    "facebook": null,
    "openingHours": null,
    "description": null,
    "priceLevel": null,
    "referenceUrl": null,
    "sources": [],
    "images": [],
    "observedOn": null,
    "localProfile": null,
    "verificationStatus": "UNVERIFIED",
    "status": "PENDING"
  }]
}
```

Only name required to stage. Unknown fields null; no invented values; coordinates numeric (both or neither), never map viewport center. categorySlug allowed: an-uong, cafe, sieu-thi, truong-hoc, y-te, co-quan, ngan-hang-atm, nhien-lieu-sac, giao-thong, dich-vu, the-thao, check-in, trai-nghiem, khu-du-lich, villa, homestay (not bat-dong-san). Subtype optional, exact LF05 values (e.g. preschool, university, rice, pho, coffee, pharmacy, grocery); unknown null. localProfile optional full LF05 object (subtype, priceFromVnd, priceToVnd, attributes, menu, source, observedOn); must match subtype and date. See HOLA_LOCAL_FIRST_V1.md. Phone must be a public business phone only; no private contacts, raw scraped content, tracking IDs or secrets. HTTPS URLs only, query/fragment removed for privacy; if exact source identity depends on query, use canonical source permalink or evidence reference. Commune and Facebook retained in private intake evidence, not automatically mapped to public fields.

sources entries: {"kind":"FIELD_SURVEY","url":null,"permissionRef":"mã phiếu khảo sát hoặc tài liệu được phép sử dụng","fields":["name","coordinates"]}. Other kinds BUSINESS_PROVIDED, AUTHORIZED_PUBLIC_SOURCE (URL required), REFERENCE_ONLY. Allowed fields name, coordinates, address, commune, phone, website, facebook, openingHours, description, priceLevel, localProfile. Source must be genuine, permissionRef must not contain secrets or PII. For every non-null fact copied, cite a permitted independent source; internal category/subtype classification is reviewer judgment. Google Maps/OSM links are reference only here, not independent evidence or permission; no copying their POI database or images. No fabricated permission references.

images entries: {"url":"https://example.org/authorized-photo.jpg","rights":"UNKNOWN","permissionRef":null}. Rights UNKNOWN, SELF_CREATED, OWNER_PERMISSION, LICENSED. Only metadata, not remotely downloaded/embedded. For actual images after draft: select 1–5 local JPG/PNG/WebP files, select rights and enter real permission reference, confirm. Reuses existing secure upload validation, image sanitization, storage variants, audit and revision; max 20 photos through this intake, only for pending place. The rights entry is an Admin attestation, not a legal verification service. Do not upload private faces, children's identifiable images without consent, unlicensed logos/photos or Google imagery. Existing Admin Places handles final review/publication.

## API
Admin-only, no public intake endpoint. GET /api/admin/ai-place-imports?status=REVIEW&offset=0 (25 rows); POST /preview and POST base (envelope); POST /:id/draft with {confirmed:true,queueMatchesReviewed:boolean,place:record}; POST /:id/reject; POST /:id/photos multipart photos, rights, permissionRef. All inherit authenticated Admin/2FA and mutation rate limit. Migration 450 additive, no new dependencies; backup/plan/migrate after CI. No production import run.

## Prompt for a separate ChatGPT chat
You are HOLA MAPS local data intake assistant. From a link, user-provided observation, business-authorized website or image, identify the entity and search independent lawful sources. A link to Google Maps is a lead only, not permission to copy facts/photos into HOLA's independent database. Do not infer name/address/coordinate from unverified search snippets as confirmed facts, do not copy protected Google Maps data, do not invent or declare rights. If no permitted source, leave facts null, use referenceUrl and optionally REFERENCE_ONLY sources. Record only public business contacts. Return exactly one valid JSON object per batch matching the above envelope. Unknown values null, empty arrays for absent sources/images, observedOn actual source observation date or null. No markdown or comments in JSON. For additional food menu data use localProfile only if supported and evidenced. For images report URLs only when relevant and allowed as reference, rights UNKNOWN unless actual rights established. Never mark PUBLISHED or VERIFIED. User must independently confirm evidence and upload authorized image files. Combine batches with the same envelope; maximum 100 places/512 KiB per upload.

Next AI06–AI10: structured field-by-field editing, map preview, explicit existing-place enrichment diff, bounded bulk review, rollback tools and staff guides. Current draft creation is manual per record, source queues separate; no automatic legal clearance or source scraping.
