# HOLA AI Data Import V3 — AI11–AI20 / HOLA-P1-314.04

V3 keeps the JSON V1 schema and ADMIN + 2FA, the existing evidence gates, local-place taxonomy, PENDING moderation, and V1/V2 routes. No new API key, migration, dependencies, automated publication, external fetching or changes to housing.

## Workflow

1. Admin → Nhập địa điểm hàng loạt → HOLA AI Data Import → Mở nhập JSON. Paste JSON or select files. Preview separates valid structure from incomplete data and suspected matches.
2. Open Xem & bổ sung. The default form supports name, category/subtype, address, commune, observation date, coordinates and optional fields. Details include optional text and source cards. Advanced JSON remains editable; original JSON is read-only. Unknown values remain null. 
3. Enter a numeric pair (latitude, longitude), or drag the HOLA map and explicitly apply a position. Default center is never saved automatically. Check the true surveyed or otherwise authorized coordinates; the basemap does not verify facts.
4. Add independent, permitted evidence with truthful permission reference and covered fields. Reference-only links remain leads, not evidence. Date is the real observation date. An incomplete but structurally valid record can be saved with null coordinates/date and reference-only sources. A half coordinate pair or incomplete declared authorized source fails schema validation; keep unknown coordinates both null and an unconfirmed source REFERENCE_ONLY.
5. Lưu hồ sơ đang bổ sung writes the reviewed data to the queue, keeps the original JSON and records an audit event. Reload and continue. Unsaved changes block common queue refresh/filter/batch controls. Review is explicitly rechecked on the server before creating a point. Checkbox confirmation cannot override missing fields or evidence.
6. Check duplicates and confirm evidence. Create only PENDING, or fill eligible empty fields on an existing place using V2 comparison. Add optional local image files by file picker, drop or paste (max 5 per operation, existing backend limits). Upload still requires image rights and a genuine permission reference; photo files are not saved with incomplete queue records, nor fetched from a URL.
7. Filter current page by readiness / suspected duplicate / incomplete. Batch selection up to 20 saved queue records; preview is version-bound and revalidated transactionally. Unsaved edits are not batch inputs. Final publication remains a separate admin action in Quản lý địa điểm.
8. Copy the new staff prompt in the panel; output still exactly JSON V1 (see V1 documentation).

## AI11–AI20

| ID | Implementation |
| --- | --- |
| AI11 | Form-first UI; advanced JSON and read-only original |
| AI12 | Vietnamese completeness checklist; server review required for creation |
| AI13 | Explicit coordinate selection on existing HOLA picker |
| AI14 | Numeric coordinate pair paste; no viewport extraction |
| AI15 | Source kinds, URL, actual permission reference and confirmed fields |
| AI16 | Persist incomplete valid REVIEW edits and optimistic data version |
| AI17 | Select/drop/paste authorized photos after native PENDING creation |
| AI18 | Readiness badges and current-page filter |
| AI19 | Updated staff prompt |
| AI20 | Batch saved data, select up to 20 ready records, stale version protection |

## API / data

POST /api/admin/ai-place-imports/:id/save-review {place,dataVersion}; returns the updated queue record with reviewedData, dataVersion and assessment. Existing list returns dataVersion and assessment for REVIEW rows. Existing review/draft/enrich accept dataVersion; for backward compatibility original unsaved rows can still use V1/V2 clients without a token. Once saved, a matching version is required. Original data/fingerprint are immutable. The searchable name and location reflect the saved edit, and no native place is mutated by save. Existing migration 450 already has reviewed_data and migration 460 supports V2. Audit action AI_POI_SAVE_REVIEW. Batch uses reviewed_data if present, otherwise original data, checks current row and batch preview version under lock.

## Release / acceptance

CI and Security must verify the new head. Tests include original V1/V2 intake/enrichment/photo/history behavior, V3 incomplete save and reload, optimistic stale version rejection, correct batch saved record, and the UI blocking creation without a valid review. Test on a migrated isolated DB and then verify on the VPS with authorized example data. No production deploy in this change. Existing rights rules are not waived. No claims of independent source verification or complete regional coverage.
