import { normalizeSingleCandidate } from './normalizeIdentifiedItem';

// Public, read-only reference RPC. This is a Supabase publishable key, never a service-role key.
// The database grants no direct table read/write to this key. No account or collection data is sent.
const REFERENCE_URL = "https://ofmgvlcvxusnatnszjll.supabase.co";
const REFERENCE_KEY = "sb_publishable_JJlRqm3-6Bp-ZjkQg07GKQ_s6OXZm_F";
const KINDS = new Set(['pipe', 'blend', 'bottle', 'cigar', 'wine']);
const FIELDS = {
  pipe: ['line_or_series','model_or_series','shape_number','shape','bowl_style','shank_shape','bend','size_class','bowl_material','stem_material','finish','country_of_origin','length_mm','weight_grams','bowl_height_mm','bowl_width_mm','bowl_diameter_mm','bowl_depth_mm'],
  blend: ['blend_type','strength','cut','packaging_size','region','country','production_status'],
  bottle: ['type','age','abv','region','country','bottle_size','edition','batch'],
  cigar: ['line','vitola','wrapper','binder','filler','country_of_origin','factory','body','strength','production_status','release_type','length_inches','ring_gauge'],
  wine: ['vintage','varietal','region','appellation','style','abv'],
};

export function normalizeGTIN(value) {
  const code = String(value ?? '').trim();
  if (![8, 12, 13, 14].includes(code.length) || !/^\d+$/.test(code) || /^0+$/.test(code)) return null;
  const gtin = code.padStart(14, '0');
  const sum = [...gtin].reduce((total, digit, i) => total + Number(digit) * (i % 2 === 0 ? 3 : 1), 0);
  return sum % 10 === 0 ? gtin : null;
}

function safeReferenceCandidate(row, itemType, originalCode) {
  if (!row || row.kind !== itemType || !row.id || !row.name?.trim?.() || !row.maker?.trim?.() ||
      !row.verified_at || !Number.isFinite(Date.parse(row.verified_at)) ||
      !row.source_url?.startsWith?.('https://') || !row.source_name?.trim?.()) return null;
  const specs = {};
  for (const field of FIELDS[itemType]) {
    const value = row.specifications?.[field];
    if ((typeof value === 'string' && value.trim() && value.length <= 500) ||
        (typeof value === 'number' && Number.isFinite(value))) specs[field] = value;
  }
  const raw = { ...specs, name: row.name, maker: row.maker, _inputBarcode: originalCode };
  if (itemType === 'wine') raw.producer = row.maker;
  if (itemType === 'pipe') raw.identified_maker = row.maker;
  if (itemType === 'cigar') raw.brand = row.maker;
  const candidate = normalizeSingleCandidate(raw, itemType, 'reference');
  if (!candidate) return null;
  candidate.name = row.name; // canonical exact name, never duplicate maker prefix
  if (itemType === 'bottle' && !specs.bottle_size) candidate.details.bottle_size = '';
  candidate.valuationSeed = {}; // no inferred acquisition price, value, condition or purchase suggestion
  const verifiedDate = row.verified_at.slice(0, 10);
  candidate.reference = { id: row.id, sourceName: row.source_name, sourceUrl: row.source_url, verifiedAt: row.verified_at, variant: String(row.variant_label || '') };
  candidate.details.evidence_used = [row.source_name + ' (' + verifiedDate + ')', String(row.variant_label || '')].filter(Boolean);
  // Preserve documented model measurements for the new-record review, never infer personal condition.
  if (itemType === 'pipe') for (const field of ['length_mm','weight_grams','bowl_height_mm','bowl_width_mm','bowl_diameter_mm','bowl_depth_mm']) {
    if (typeof specs[field] === 'number' && specs[field] > 0) candidate.details[field] = specs[field];
  }
  return candidate;
}

export async function lookupCommercialReference(code, itemType, { fetchImpl = globalThis.fetch, timeoutMs = 2500, url = REFERENCE_URL, key = REFERENCE_KEY } = {}) {
  const gtin = normalizeGTIN(code);
  if (!gtin || !KINDS.has(itemType) || !url || !key || typeof fetchImpl !== 'function') return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetchImpl(url + '/rest/v1/rpc/lookup_catalog_gtin', {
      method: 'POST', headers: { apikey: key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_gtin: gtin, p_kind: itemType }), signal: controller.signal,
    });
    if (!response.ok) return null;
    const rows = await response.json();
    if (!Array.isArray(rows) || !rows.length || rows.length > 21) return null;
    const candidates = rows.map(row => safeReferenceCandidate(row, itemType, String(code).trim())).filter(Boolean);
    if (!candidates.length || candidates.length !== rows.length || new Set(candidates.map(x=>x.reference.id)).size !== candidates.length) return null;
    // A barcode may span multiple vintages/variants. Never select an ambiguous match.
    const confidence = candidates.length === 1 && itemType !== 'wine' ? 'high' : 'medium';
    return { itemType, confidence, confidenceScore: confidence === 'high' ? 95 : 60, candidates, selected: null, referenceSource: true,
      ...(candidates.length > 1 ? { fallbackMessage: 'Several verified records share this barcode. Compare the edition or size before selecting.' } : {}) };
  } catch {
    return null; // existing lookup remains available if the reference catalog cannot answer
  } finally {
    clearTimeout(timer);
  }
}

