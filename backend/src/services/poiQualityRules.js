import {AppError} from '../utils/AppError.js';
// Shared predicates for the audit and the imported-place review queue.
// User input never becomes SQL; all fragments are fixed and alias ip.
export const POI_QUALITY_ISSUES=Object.freeze({
 MISSING_ADDRESS:`NULLIF(BTRIM(COALESCE(ip.address,'')),'') IS NULL`,
 MISSING_CATEGORY:`NOT EXISTS (SELECT 1 FROM categories qc WHERE qc.slug=ip.mapped_category_slug)`,
 STALE:`ip.last_seen_at < NOW()-INTERVAL '90 days'`,
 CLOSED:`LOWER(COALESCE(ip.operating_status,'')) IN ('temporarily_closed','permanently_closed')`
});
export const POI_PENDING_SQL=`ip.import_status IN ('NEW','REVIEW') AND ip.mapped_category_slug IS DISTINCT FROM 'bat-dong-san'`;
export function poiQualityFilter(issue='ALL'){
 if(issue==='ALL')return null;
 if(typeof issue!=='string'||!Object.hasOwn(POI_QUALITY_ISSUES,issue))throw new AppError('Bộ lọc chất lượng không hợp lệ.',400);
 return '('+POI_PENDING_SQL+') AND ('+POI_QUALITY_ISSUES[issue]+')';
}
