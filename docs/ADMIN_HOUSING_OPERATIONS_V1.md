# Admin housing operations V1 (HOLA-P1-139.02)

The internal contact directory is distinct from platform user accounts, existing listing contact fields, and time-limited advertiser role review. A contact may be linked explicitly to multiple canonical listings. Neither a link nor a role proves legal ownership, transfers permissions, changes any public contact, or grants a badge. Do not copy contact information from other sources without authorization. There is no automatic linkage, deduplication, backfill, or seed. Archive clears the internal phone; names and association history are retained internally for operational accountability, subject to the operator's retention review.

## API (ADMIN, existing authenticated/2FA admin router, private no-store)
- POST /api/admin/housing/contacts/search: JSON {q?,role?,status?,limit?,offset?}. No raw phone in list.
- POST /api/admin/housing/contacts: {name,role,phone:string|null,permissionConfirmed:true}.
- GET /api/admin/housing/contacts/:id: explicit private detail.
- PATCH /api/admin/housing/contacts/:id: complete contact fields plus status, expectedVersion. ARCHIVED requires phone:null.
- POST /api/admin/housing/assets/search: {kind:"ALL"|"BUILDINGS",q?,contactId?,availability?,limit?,offset?}. BUILDINGS is residential rental HOUSE/APARTMENT; one item per existing place_id, not a deduplicated building registry.
- GET /api/admin/housing/assets/:id: current room catalog, counts, status, linked contact summaries and one pending owner proposal. Unknown counts stay null; inactive counts are historical.
- POST /api/admin/housing/assets/:id/contacts: {contactId,action:"LINK"|"UNLINK",confirmed:true}. Explicit link, idempotent, at most 20 contacts per asset.
- PATCH /api/admin/housing/assets/:id/rooms: {baseVersion,expectedVersion,checkedInventory:true,types}. Active eligible rental only; no pending proposal; locks canonical place and housing row, applies existing room projection and DB trigger. Cannot publish/unarchive or transfer ownership. Existing owner proposal review remains at community-tools/admin/rooms/:id.

Search terms and phone are not sent in URLs. Audit includes only internal IDs/field actions and aggregate counts; no personal contact values. This module does not create a tenant/lease database or track personal occupant names, room-level reservations, or legal ownership. Do not expose internal tables through exports or analytics. Use existing authentication/2FA and review actual staff access.

## Acceptance
Migration 410 additive DDL only, bounded locks, no historical migration changes. Verify backup and restore on isolated PG16/PostGIS; verify both fresh migration and rerun/upgrade on staging. Validate Admin 2FA, deny ordinary roles, no public leakage, explicit linkage and archive, concurrent/stale room edits, pending proposal conflict, representative pricing and expiry, full vacancy cancellation and both ADMIN/USER source public catalog behavior. Verify responsive mobile/desktop UI. No production deployment or live data manipulation without operator approval.
