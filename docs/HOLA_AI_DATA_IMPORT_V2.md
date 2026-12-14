# HOLA AI Data Import V2 — HOLA-P1-314.02 / AI06–AI10

Builds on V1, same schemaVersion:1, same intake queue and ADMIN + 2FA. No new paid API. Migration 460 adds enrichment linkage/status, revision references and audit index, no rewrite of existing places.

| Task | Implementation |
| --- | --- |
| AI06 | Review endpoint excludes current intake from duplicate checks. Compare six native fields (address, description, business phone, website, price level, opening hours) with existing place. Only blank fields selectable; conflicts remain read-only. Match must be exact accent-folded name, same category, within 100 m and full required evidence; no demo/housing/outside area. Administrator explicitly confirms; version bound to incoming JSON, snapshot and last revision, rechecked under transaction lock. Existing status and coordinates stay unchanged; a published POI may receive explicitly approved missing-field enrichment. |
| AI07 | On-demand read-only preview using existing HOLA map picker, no fake default marker for missing or out-of-coverage coordinates. Does not prove coordinates or fetch source links. |
| AI08 | Select up to 20 original intake records from current page, preview eligible vs skipped, explicitly confirm. Server recomputes checks, does not waive any duplicate or source gate, creates only native PENDING drafts; per-item savepoint for operational rejection, unexpected error rolls back entire transaction. Unsaved edits excluded; handle such rows individually. |
| AI09 | Paginated existing AI audit history, reopen previously rejected untouched intake, undo a missing-field enrichment only if current snapshot and most recent revision still match. Restore selected fields only; no delete, no automatic rollback of uploaded images, no archive/publication of previously created drafts. For other corrections use existing Admin Places. |
| AI10 | Staff prompt embedded in panel with copy button, same JSON V1 schema and taxonomy. |

## Operating
1. Admin → Nhập địa điểm hàng loạt → HOLA AI Data Import → Mở nhập JSON. Before the navigation fix the dashboard card was named **Duyệt dữ liệu mới**. Direct URL: [/admin/place-imports](https://maps.dothihoalac.vn/admin/place-imports). ADMIN can also use **HOLA AI Import** in the Quản lý địa điểm header; the panel requires ADMIN and remains collapsed until opened.
2. Paste or upload files, preview and stage. Review each record or open Duyệt nhóm. To compare, open Xem & bổ sung → Kiểm tra lại hồ sơ; select missing fields only after real verification. To view coordinates, Xem trước vị trí.
3. Choose matching target and explicit confirmation; fill only selected blanks. Duplicate matches too weak for enrichment require manual editor. No automatic merge.
4. Batch eligible original records only; confirm source rights for every included item. Review PENDING drafts in existing Admin Places before publication; upload authorized files via V1 flow. Refresh queue after batch result.
5. Lịch sử shows operations; filter Đã bổ sung to undo when unchanged, Đã bỏ qua to reopen. Copy staff prompt from Hướng dẫn nhân sự.
6. Source URL and image rights restrictions from V1 remain. No external crawling, remote photo download, invented coordinates/permissions or auto publication.

## Endpoints
POST /api/admin/ai-place-imports/:id/review {place}; /:id/enrich {place,placeId,fields,version,confirmed:true}; /:id/rollback and /:id/reopen {confirmed:true}; /batch-preview {ids}; /batch-draft {items:[{id,version}],confirmed:true}; GET /history?offset=0. All authenticated ADMIN/2FA; existing AI limiter for POST. Existing V1 endpoints unchanged.

## Release gates
CI unit + isolated PostGIS + frontend E2E, security, manual backup and migration plan, migrate 460, build/restart, verify live Admin 2FA and actual map basemap, then sample preview/draft/enrichment/undo/history. No production data or deployment executed by this change. Existing database and image rights require human verification.
