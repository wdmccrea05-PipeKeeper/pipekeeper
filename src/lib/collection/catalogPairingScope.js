/** Shared inventory scope and stable ordering for existing catalog comparisons. */
import { isItemAiEligible } from '@/platform/aiEligibility';
import { isActiveRecord } from './activeFilters';
import { getBlendTotalOz } from './tobaccoSelectors';
export function isCatalogComparisonEligible(record) {
  return Boolean(isActiveRecord(record) && isItemAiEligible(record) && !record.retired && !record.wishlist && !record.shopping_list && (!record.lifecycle_status || record.lifecycle_status === 'active'));
}
const number = value => Number.isFinite(Number(value)) ? Number(value) : 0;
const first = (value,fallback) => value != null && value !== '' && Number.isFinite(Number(value)) ? Number(value) : fallback;
export function catalogBlendQuantity(record) {
  const canonical=getBlendTotalOz(record);
  if(canonical>0)return canonical;
  return Math.max(0,first(record?.tin_total_quantity_oz,number(record?.tin_size_oz)*number(record?.tin_total_tins))+number(record?.bulk_total_quantity_oz)+first(record?.pouch_total_quantity_oz,number(record?.pouch_size_oz)*number(record?.pouch_total_pouches)));
}
export const isStockedCatalogBlend = record => isCatalogComparisonEligible(record) && catalogBlendQuantity(record)>0;
/** Preserve canonical scores; no favorite/frequency rank boost, no arbitrary diversification. */
export function compareCatalogScores(a,b) {
  return (b.score??0)-(a.score??0) || (b.technicalScore??b.technical_score??0)-(a.technicalScore??a.technical_score??0) || (b.rawTechnicalScore??b.raw_technical_score??0)-(a.rawTechnicalScore??a.raw_technical_score??0) || (b.confidence??0)-(a.confidence??0);
}
export function compareCatalogBlendRows(a,b) {
  return compareCatalogScores(a,b) || String(a.blendName??a.tobacco_name??a.blend_name??a.name??'').localeCompare(String(b.blendName??b.tobacco_name??b.blend_name??b.name??'')) || String(a.blendId??a.tobacco_id??a.id??'').localeCompare(String(b.blendId??b.tobacco_id??b.id??''));
}
