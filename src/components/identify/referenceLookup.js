import { normalizeSingleCandidate } from './normalizeIdentifiedItem';

// Public, read-only reference RPC. This is a Supabase publishable key, never a service-role key.
// The database grants no direct table read/write to this key. No account or collection data is sent.
const REFERENCE_URL = "https://ofmgvlcvxusnatnszjll.supabase.co";
const REFERENCE_KEY = "sb_publishable_JJlRqm3-6Bp-ZjkQg07GKQ_s6OXZm_F";
const KINDS = new Set(['pipe', 'blend', 'bottle', 'cigar', 'wine']);
const FIELDS = {
  pipe: ['line_or_series','model_or_series','shape_number','shape','bowl_style','shank_shape','bend','size_class','bowl_material','stem_material','finish','country_of_origin','length_mm','weight_grams','bowl_height_mm','bowl_width_mm','bowl_diameter_mm','bowl_depth_mm','production_count','release_year'],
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

function safeSpecifications(row, itemType) {
  const specs = {};
  for (const field of FIELDS[itemType]) {
    const value = row.specifications?.[field];
    if ((typeof value === 'string' && value.trim() && value.length <= 500) ||
        (typeof value === 'number' && Number.isFinite(value))) specs[field] = value;
  }
  return specs;
}

function safeReferenceCandidate(row, itemType, originalCode) {
  if (!row || row.kind !== itemType || !row.id || !row.name?.trim?.() || !row.maker?.trim?.() ||
      !row.verified_at || !Number.isFinite(Date.parse(row.verified_at)) ||
      !row.source_url?.startsWith?.('https://') || !row.source_name?.trim?.()) return null;
  const specs = safeSpecifications(row, itemType);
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



// Only a user-submitted product-name query is sent to this public read-only RPC.
// Do not send account identity, personal notes, authentication tokens or collection records.
function normalizeProductQuery(query) {
  if (typeof query !== 'string') return null;
  const trimmed = query.trim();
  if (trimmed.length < 3 || trimmed.length > 160 || /[\x00-\x1f\x7f@]/.test(trimmed) ||
      /(?:https?:\/\/|www\.)/i.test(trimmed) || !/[\p{L}\p{N}]/u.test(trimmed)) return null;
  return trimmed;
}

function nameIdentity(value) {
  return String(value || '').normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

// Allowed values mirror the persisted entity schemas. Preserve manufacturer
// terminology in evidence rather than substituting a guessed classification.
const RECORD_ENUMS = {
  "pipe": {
    "shape": [
      "Billiard",
      "Bent Billiard",
      "Apple",
      "Bent Apple",
      "Dublin",
      "Bent Dublin",
      "Bulldog",
      "Rhodesian",
      "Canadian",
      "Liverpool",
      "Lovat",
      "Lumberman",
      "Prince",
      "Author",
      "Brandy",
      "Pot",
      "Tomato",
      "Egg",
      "Acorn",
      "Pear",
      "Cutty",
      "Devil Anse",
      "Hawkbill",
      "Diplomat",
      "Poker",
      "Cherrywood",
      "Duke",
      "Don",
      "Tankard",
      "Churchwarden",
      "Nosewarmer",
      "Vest Pocket",
      "MacArthur",
      "Calabash",
      "Reverse Calabash",
      "Cavalier",
      "Freehand",
      "Blowfish",
      "Volcano",
      "Horn",
      "Nautilus",
      "Tomahawk",
      "Bullmoose",
      "Bullcap",
      "Oom Paul (Hungarian)",
      "Tyrolean",
      "Unknown",
      "Other"
    ],
    "bowl_style": [
      "Cylindrical (Straight Wall)",
      "Conical (Tapered)",
      "Rounded / Ball",
      "Oval / Egg",
      "Squat / Pot",
      "Chimney (Tall)",
      "Paneled",
      "Faceted / Multi-Panel",
      "Horn-Shaped",
      "Freeform",
      "Unknown"
    ],
    "shank_shape": [
      "Round",
      "Diamond",
      "Square",
      "Oval",
      "Paneled / Faceted",
      "Military / Army Mount",
      "Freeform",
      "Unknown"
    ],
    "bend": [
      "Straight",
      "1/4 Bent",
      "1/2 Bent",
      "3/4 Bent",
      "Full Bent",
      "S-Bend",
      "Unknown"
    ],
    "size_class": [
      "Vest Pocket",
      "Small",
      "Standard",
      "Large",
      "Magnum / XL",
      "Churchwarden",
      "MacArthur",
      "Unknown"
    ],
    "bowl_material": [
      "Briar",
      "Cherry Wood",
      "Clay",
      "Corn Cob",
      "Meerschaum",
      "Morta",
      "Olive Wood",
      "Other"
    ],
    "stem_material": [
      "Acrylic",
      "Amber",
      "Bone",
      "Cumberland",
      "Ebonite",
      "Horn",
      "Lucite",
      "Other",
      "Vulcanite"
    ],
    "finish": [
      "Carved",
      "Natural",
      "Other",
      "Partially Rusticated",
      "Rusticated",
      "Sandblast",
      "Smooth"
    ]
  },
  "blend": {
    "blend_type": [
      "American",
      "Aromatic",
      "Balkan",
      "Burley",
      "Burley-based",
      "Cavendish",
      "Codger Blend",
      "Dark Fired Kentucky",
      "English",
      "English Aromatic",
      "English Balkan",
      "Full English/Oriental",
      "Kentucky",
      "Lakeland",
      "Latakia Blend",
      "Navy Flake",
      "Oriental/Turkish",
      "Other",
      "Perique",
      "Shag",
      "Virginia",
      "Virginia/Burley",
      "Virginia/Oriental",
      "Virginia/Perique"
    ],
    "cut": [
      "Broken Flake",
      "Coin",
      "Crumble Cake",
      "Cube Cut",
      "Flake",
      "Other",
      "Plug",
      "Ready Rubbed",
      "Ribbon",
      "Rope",
      "Shag",
      "Twist"
    ],
    "strength": [
      "Full",
      "Medium",
      "Medium-Full",
      "Mild",
      "Mild-Medium"
    ],
    "production_status": [
      "Current Production",
      "Discontinued",
      "Limited Edition",
      "Vintage"
    ]
  },
  "bottle": {
    "type": [
      "Single Malt",
      "Blended Malt",
      "Single Grain",
      "Blended Grain",
      "Blended Whiskey",
      "Bourbon",
      "Rye",
      "Tennessee Whiskey",
      "Irish Whiskey",
      "Scotch Whisky",
      "Other"
    ],
    "bottle_size": [
      "50ml",
      "100ml",
      "200ml",
      "375ml",
      "500ml",
      "700ml",
      "750ml",
      "1L",
      "1.75L",
      "Other"
    ]
  },
  "cigar": {
    "body": [
      "mild",
      "mild_medium",
      "medium",
      "medium_full",
      "full"
    ],
    "strength": [
      "mild",
      "mild_medium",
      "medium",
      "medium_full",
      "full"
    ],
    "production_status": [
      "regular_production",
      "limited",
      "discontinued",
      "seasonal",
      "unknown"
    ],
    "release_type": [
      "regular",
      "limited_edition",
      "annual_release",
      "special_release",
      "collaboration"
    ]
  },
  "wine": {
    "style": [
      "red",
      "white",
      "rosé",
      "sparkling",
      "dessert",
      "fortified",
      "orange",
      "other"
    ]
  }
};
export function schemaSafeModelFields(raw, itemType, detailSentences, sourceLabel = 'Published') {
  for (const [field, allowed] of Object.entries(RECORD_ENUMS[itemType])) {
    if (raw[field] === undefined) continue;
    const published = raw[field];
    let mapped = typeof published === 'string' ? allowed.find(value => nameIdentity(value) === nameIdentity(published)) : undefined;
    if (itemType === 'pipe' && field === 'bend' && nameIdentity(published) === 'half bent') mapped = '1/2 Bent';
    if (mapped !== published) {
      detailSentences.push(sourceLabel + ' ' + field.replaceAll('_', ' ') + ': ' + published + '.');
    }
    if (mapped === undefined) delete raw[field];
    else raw[field] = mapped;
  }
  const numericFields = {
    pipe: ['length_mm','weight_grams','bowl_height_mm','bowl_width_mm','bowl_diameter_mm','bowl_depth_mm','production_count','release_year'],
    bottle: ['age','abv'],
    cigar: ['length_inches','ring_gauge'],
    wine: ['vintage','abv'],
    blend: [],
  }[itemType];
  for (const field of numericFields) {
    if (raw[field] === undefined) continue;
    const value = raw[field];
    const min = (field === 'age' || field === 'abv') ? 0 : Number.MIN_VALUE;
    if (typeof value === 'number' && Number.isFinite(value) && value >= min && (field !== 'abv' || value <= 100) && (field !== 'production_count' || (Number.isInteger(value) && value <= 10000000)) && (field !== 'release_year' || (Number.isInteger(value) && value >= 1800 && value <= 2100))) continue;
    detailSentences.push(sourceLabel + ' ' + field.replaceAll('_', ' ') + ': ' + value + '.');
    delete raw[field]; // do not guess units or parse undocumented numeric values
  }
}

function safeNameResult(row, itemType, query) {
  if (!row || typeof row.id !== 'string' || typeof row.verified_at !== 'string') return null;
  const candidate = safeReferenceCandidate(row, itemType, '');
  if (!candidate) return null;
  const source = new URL(candidate.reference.sourceUrl);
  if (source.protocol !== 'https:' || source.username || source.password || !source.hostname) return null;

  const specs = safeSpecifications(row, itemType);
  const { reference } = candidate;
  const brandField = { pipe: 'maker', blend: 'manufacturer', bottle: 'distillery', cigar: 'brand', wine: 'producer' }[itemType];
  const raw = {
    ...specs,
    name: candidate.name,
    [brandField]: candidate.maker,
    source_url: reference.sourceUrl,
    source_domain: source.hostname,
    _reference: reference,
  };

  // Quick Add uses metadata as its confirmation payload. Preserve the evidence
  // in notes/description as well as the machine-readable reference object.
  const datedSource = reference.sourceName + ' (verified ' + reference.verifiedAt.slice(0, 10) + ')';
  const detailSentences = [];
  if (reference.variant) detailSentences.push('Catalog variant: ' + reference.variant + '.');
  if (itemType === 'pipe') {
    const design = [specs.bowl_style, specs.shank_shape, specs.bend, specs.size_class, specs.bowl_material, specs.stem_material, specs.finish].filter(Boolean);
    if (design.length) detailSentences.push('Published design details: ' + design.join(', ') + '.');
    raw.line_series = specs.line_or_series || specs.model_or_series || '';
    const dimensions = [
      ['bowl_diameter_mm', 'chamber diameter', 'mm'], ['bowl_depth_mm', 'chamber depth', 'mm'],
      ['bowl_width_mm', 'outer bowl width', 'mm'], ['bowl_height_mm', 'bowl height', 'mm'],
      ['length_mm', 'overall length', 'mm'], ['weight_grams', 'weight', 'g'],
    ].filter(([key]) => typeof specs[key] === 'number' && specs[key] > 0)
      .map(([key, label, unit]) => label + ' ' + specs[key] + ' ' + unit);
    if (dimensions.length) detailSentences.push('Published model measurements: ' + dimensions.join(', ') + '.');
    if (Number.isInteger(specs.production_count) && specs.production_count>0 && specs.production_count<=10000000) detailSentences.push('Documented edition size: '+specs.production_count+' pieces.');
    if (Number.isInteger(specs.release_year) && specs.release_year>=1800 && specs.release_year<=2100) detailSentences.push('Documented release year: '+specs.release_year+'.');
    raw.evidence_used = [datedSource + ': ' + reference.sourceUrl];
  }
  if (itemType === 'bottle' && specs.edition) detailSentences.push('Published edition: ' + specs.edition + '.');
  if (itemType === 'blend') {
    const components = row.specifications?.components ?? row.specifications?.tobacco_components;
    if (Array.isArray(components) && components.length > 0 && components.length <= 20 &&
        components.every(value => typeof value === 'string' && value.trim() && value.length <= 100)) {
      raw.tobacco_components = [...new Set(components.map(value => value.trim()))];
      detailSentences.push('Published components: ' + raw.tobacco_components.join(', ') + '.');
    }
  }
  if (itemType === 'cigar') {
    if (specs.factory) detailSentences.push('Published factory: ' + specs.factory + '.');
    const dimensions = [
      specs.length_inches && 'length ' + specs.length_inches + ' in',
      specs.ring_gauge && 'ring gauge ' + specs.ring_gauge,
    ].filter(Boolean);
    if (dimensions.length) detailSentences.push('Published dimensions: ' + dimensions.join(', ') + '.');
  }
  schemaSafeModelFields(raw, itemType, detailSentences);
  detailSentences.push('Verified catalog reference: ' + datedSource + '. ' + reference.sourceUrl);
  detailSentences.push('Review the model and variant against your own item.');
  raw.description = detailSentences.join(' ');

  const q = nameIdentity(query);
  // Never equate source verification to ownership/identity certainty, especially
  // if a typed query only matches a prefix or omits a variant/vintage.
  const identities = [
    candidate.name,
    candidate.maker + ' ' + candidate.name,
    candidate.name + ' ' + reference.variant,
    candidate.maker + ' ' + candidate.name + ' ' + reference.variant,
  ].map(nameIdentity);
  const includesVariant = !reference.variant || q.includes(nameIdentity(reference.variant));
  const exact = identities.includes(q) && includesVariant &&
    (itemType !== 'wine' || (specs.vintage && q.split(' ').includes(String(specs.vintage))));
  // Keep allowlisted, original source values available for read-only review.
  // Unlike raw (the app-schema mapping), documented can contain terminology
  // that cannot be stored in an enum. Never use it as a write payload.
  const documented = { ...specs };
  if (Array.isArray(raw.tobacco_components)) documented.tobacco_components = raw.tobacco_components;
  return { raw, reference, exact, documented };
}

/**
 * Returns verified reference matches (not an automatically selected item).
 * Null indicates a miss, malformed response or service outage: callers can fall
 * back to existing online enrichment. Multiple variants are preserved.
 */
export async function lookupCommercialReferenceName(query, itemType, { fetchImpl = globalThis.fetch, timeoutMs = 2500, url = REFERENCE_URL, key = REFERENCE_KEY, maxResults = 10, strict = false } = {}) {
  const pQuery = normalizeProductQuery(query);
  if (!pQuery || !KINDS.has(itemType)) return strict ? [] : null;
  if (!url || !key || typeof fetchImpl !== 'function') {
    if (strict) throw new Error('Catalog unavailable');
    return null;
  }
  // Allow at least two matches even when a caller requests one: otherwise an
  // ambiguous query could incorrectly appear to identify a single edition.
  const limit = Math.max(2, Math.min(10, Number.isFinite(maxResults) ? Math.floor(maxResults) : 10));
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetchImpl(url + '/rest/v1/rpc/lookup_catalog_name', {
      method: 'POST', credentials: 'omit',
      headers: { apikey: key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_query: pQuery, p_kind: itemType, p_limit: limit }), signal: controller.signal,
    });
    if (!response.ok) throw new Error('Catalog unavailable');
    const rows = await response.json();
    if (!Array.isArray(rows) || rows.length > limit) throw new Error('Invalid catalog response');
    if (!rows.length) return strict ? [] : null;
    const matches = rows.map(row => safeNameResult(row, itemType, pQuery));
    if (matches.some(x => !x) || new Set(matches.map(x => x.reference.id)).size !== matches.length) throw new Error('Invalid catalog response');
    return matches;
  } catch (error) {
    if (strict) throw error;
    return null;
  } finally {
    clearTimeout(timer);
  }
}
