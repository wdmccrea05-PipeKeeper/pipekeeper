// Read-only comparison: documented public product facts are not observations
// of an individual owned item. No mutation capability belongs in this module.
const ENTITY_NAMES = { pipe: 'Pipe', blend: 'TobaccoBlend', bottle: 'Bottle', cigar: 'Cigar', wine: 'Wine' };
const MAKER_FIELDS = { pipe: 'maker', blend: 'manufacturer', bottle: 'distillery', cigar: 'brand', wine: 'producer' };
const field = (key, policy = 'catalog', saved = key, unit = '') => ({ key, policy, saved, unit });
export const REFERENCE_FIELDS = {
  pipe: [
    field('shape_number', 'identity', ['shape_number', 'shapeNumber', 'shape_code']),
    field('line_or_series', 'identity', ['line_or_series', 'line_series', 'series']),
    field('shape'), field('bowl_style', 'catalog', ['bowlStyle', 'bowl_style']),
    field('shank_shape', 'catalog', ['shankShape', 'shank_shape']), field('bend'),
    field('size_class', 'catalog', ['sizeClass', 'size_class']), field('bowl_material'),
    field('stem_material'), field('finish'), field('country_of_origin'),
    field('production_count', 'catalog', 'edition_size'), field('release_year', 'referenceOnly', []),
    field('length_mm', 'measurement', 'length_mm', 'mm'), field('weight_grams', 'measurement', 'weight_grams', 'g'),
    field('bowl_height_mm', 'measurement', 'bowl_height_mm', 'mm'),
    field('bowl_width_mm', 'measurement', 'bowl_width_mm', 'mm'),
    field('bowl_diameter_mm', 'measurement', 'bowl_diameter_mm', 'mm'),
    field('bowl_depth_mm', 'measurement', 'bowl_depth_mm', 'mm'),
  ],
  blend: [
    field('blend_type'), field('tobacco_components'), field('cut'), field('strength'),
    field('production_status'), field('packaging_size', 'referenceOnly', []),
    field('region', 'referenceOnly'), field('country', 'referenceOnly'),
  ],
  bottle: [
    field('type'), field('age', 'identity', 'age', 'yr'), field('abv', 'identity', 'abv', '%'),
    field('bottle_size', 'identity'), field('edition', 'identity'), field('batch', 'identity'),
    field('region'), field('country'),
  ],
  cigar: [
    field('line', 'identity'), field('vitola', 'identity'), field('wrapper'), field('binder'), field('filler'),
    field('country_of_origin'), field('factory'), field('body', 'referenceOnly'), field('strength', 'referenceOnly'),
    field('production_status'), field('release_type'),
    field('length_inches', 'measurement', 'length_inches', 'in'), field('ring_gauge', 'measurement'),
  ],
  wine: [
    field('vintage', 'identity'), field('varietal'), field('region'), field('appellation'),
    field('style'), field('abv', 'identity', 'abv', '%'),
  ],
};

function normalize(value) {
  return String(value ?? '').normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

function known(value) {
  if (Array.isArray(value)) return value.length > 0 && value.every(known);
  if (typeof value === 'number') return Number.isFinite(value);
  if (typeof value !== 'string' || !value.trim()) return false;
  return !['unknown', 'other', 'n a', 'none', 'not specified', 'not available'].includes(normalize(value));
}

function ownerKey(email) {
  return typeof email === 'string' ? email.trim().toLowerCase() : '';
}

function readSaved(record, spec) {
  const keys = Array.isArray(spec.saved) ? spec.saved : [spec.saved];
  return keys.map(key => record?.[key]).find(known);
}

function readDocumented(match, spec) {
  const source = match?.documented || match?.raw || {};
  if (spec.key === 'line_or_series') return source.line_or_series || source.model_or_series || source.line_series;
  return source[spec.key];
}

function readMapped(match, spec) {
  const raw = match?.raw || {};
  if (spec.key === 'line_or_series') return raw.line_or_series || raw.model_or_series || raw.line_series;
  return raw[spec.key];
}

function equalValue(a, b, key) {
  if (Array.isArray(a) || Array.isArray(b)) {
    return Array.isArray(a) && Array.isArray(b) &&
      JSON.stringify(a.map(normalize).sort()) === JSON.stringify(b.map(normalize).sort());
  }
  if (key === 'shape_number') return normalize(a).replace(/\s/g, '') === normalize(b).replace(/\s/g, '');
  if (key === 'bottle_size') {
    const volume = value => {
      const parsed = String(value).trim().toLowerCase().match(/^(\d+(?:\.\d+)?)\s*(ml|l)$/);
      return parsed ? Number(parsed[1]) * (parsed[2] === 'l' ? 1000 : 1) : null;
    };
    const x = volume(a), y = volume(b);
    if (x !== null && y !== null) return x === y;
  }
  if (typeof a === 'number' || typeof b === 'number') {
    const x = Number(a), y = Number(b);
    if (Number.isFinite(x) && Number.isFinite(y)) return x === y;
  }
  return normalize(a) === normalize(b);
}

function removeMaker(name, maker) {
  const text = normalize(name);
  const prefix = normalize(maker);
  return prefix && text.startsWith(prefix + ' ') ? text.slice(prefix.length + 1) : text;
}

function exactNames(kind, record, match) {
  const maker = MAKER_FIELDS[kind];
  if (!maker || !known(record?.[maker]) || !known(match?.raw?.[maker])
      || normalize(record[maker]) !== normalize(match.raw[maker])) return false;
  const actual = removeMaker(record.name, record[maker]);
  const canonical = removeMaker(match.raw.name, match.raw[maker]);
  if (!actual || !canonical) return false;
  if (actual === canonical) return true;
  // Wine records often keep the vintage in a separate field instead of the name.
  if (kind === 'wine' && known(record.vintage) && equalValue(record.vintage, match.raw.vintage, 'vintage')) {
    const vintage = String(record.vintage);
    return actual + ' ' + vintage === canonical || canonical + ' ' + vintage === actual;
  }
  const variant = normalize(match.reference?.variant);
  return Boolean(variant && actual === canonical + ' ' + variant);
}

function identityConflict(kind, record, match) {
  return REFERENCE_FIELDS[kind].some(spec => {
    if (spec.policy !== 'identity') return false;
    const saved = readSaved(record, spec);
    const published = readDocumented(match, spec);
    return known(saved) && known(published) && !equalValue(saved, published, spec.key);
  });
}

function verifiedReference(match) {
  const ref = match?.reference;
  try {
    const url = new URL(ref?.sourceUrl);
    return Boolean(ref?.id && ref.sourceName && Number.isFinite(Date.parse(ref.verifiedAt))
      && url.protocol === 'https:' && !url.username && !url.password);
  } catch { return false; }
}

/**
 * Require same manufacturer + exact model name (with documented wine vintage
 * handling); do not treat a verified source as proof of an item's ownership or
 * edition. Multiple candidates with unresolved identity remain ambiguous.
 */
export function referenceIdentity(kind, record, match, matches = []) {
  if (!REFERENCE_FIELDS[kind] || !verifiedReference(match) || !exactNames(kind, record, match)
      || identityConflict(kind, record, match)) return 'mismatch';
  const peers = matches.filter(other => verifiedReference(other) &&
    exactNames(kind, record, other) && !identityConflict(kind, record, other));
  if (peers.length > 1) return 'ambiguous';
  // A variant not established by saved information must be checked against the
  // user's physical label. A positive attestation is still required in every case.
  const variant = normalize(match.reference.variant);
  const name = normalize(record.name);
  const knownIdentifier = REFERENCE_FIELDS[kind].some(spec => spec.policy === 'identity' &&
    known(readSaved(record, spec)) && known(readDocumented(match, spec)) &&
    equalValue(readSaved(record, spec), readDocumented(match, spec), spec.key));
  if ((variant && !(' ' + name + ' ').includes(' ' + variant + ' ') && !knownIdentifier)
      || (kind === 'wine' && !known(record.vintage))) return 'confirmVariant';
  return 'exact';
}

export function compareReference(kind, record, match, matches = []) {
  if (!REFERENCE_FIELDS[kind] || !verifiedReference(match)) return { identity: 'mismatch', rows: [] };
  const identity = referenceIdentity(kind, record, match, matches);
  const rows = REFERENCE_FIELDS[kind].map(spec => {
    const current = readSaved(record, spec);
    const documented = readDocumented(match, spec);
    const proposed = readMapped(match, spec);
    const supported = known(proposed);
    const status = !known(documented) ? 'unknownReference'
      : !known(current) ? 'missing'
      : equalValue(current, documented, spec.key) || (supported && equalValue(current, proposed, spec.key)) ? 'same' : 'different';
    return { ...spec, current, documented, proposed, status,
      unsupported: spec.policy === 'catalog' && known(documented) && !supported,
      mapped: supported && known(documented) && !equalValue(documented, proposed, spec.key),
      eligible: ['exact', 'confirmVariant'].includes(identity) &&
        spec.policy === 'catalog' && supported && ['missing', 'different'].includes(status),
    };
  });
  return { identity, rows };
}

export function initialReferenceQuery(kind, record) {
  const maker = record?.[MAKER_FIELDS[kind]] || '';
  const name = record?.name || '';
  // Only used as visible, editable input, never sent without explicit Search.
  return [normalize(name).startsWith(normalize(maker) + ' ') ? '' : maker, name,
    kind === 'wine' && record?.vintage && !normalize(name).split(' ').includes(String(record.vintage)) ? record.vintage : '',
  ].filter(Boolean).join(' ');
}

export function referenceValue(value, unit = '') {
  if (!known(value)) return null;
  return (Array.isArray(value) ? value.join(', ') : String(value)) + (unit ? ' ' + unit : '');
}

export function approvedCorrectionRows(comparison, keys, confirmed) {
  if (!confirmed || !['exact', 'confirmVariant'].includes(comparison.identity)) return [];
  const selected = new Set(keys);
  return comparison.rows.filter(row => row.eligible && selected.has(row.key));
}

export function canReviewOwnedRecord(record, email, userId) {
  if (!record?.id || !ownerKey(email) || ownerKey(record.created_by) !== ownerKey(email)) return false;
  return !record.created_by_id || Boolean(userId && record.created_by_id === userId);
}

function recordSignature(kind, record) {
  const maker = MAKER_FIELDS[kind];
  return JSON.stringify([record?.id, ownerKey(record?.created_by), record?.created_by_id ?? null, record?.updated_date ?? null,
    record?.name, record?.[maker], ...(kind==='pipe'?[record?.production_classification,record?.edition_number,record?.one_of_a_kind,record?.is_one_of_a_kind,record?.commissioned,record?.unique,record?.production_type]:[]), ...(REFERENCE_FIELDS[kind] || []).map(spec => readSaved(record, spec) ?? null)]);
}

export function referenceReviewKey(kind, record) {
  return recordSignature(kind, record);
}

// Before a handoff/copy, reject stale or no-longer-owned records. No write or
// automatic mutation is attempted; the existing Edit flow performs its own save.
export async function verifyReferenceReviewFresh(api, { kind, record, email, userId }) {
  if (!ENTITY_NAMES[kind] || !canReviewOwnedRecord(record, email, userId)) return false;
  try {
    const owner = await api.auth.me();
    if (ownerKey(owner?.email) !== ownerKey(email) || (userId && owner?.id !== userId) || !canReviewOwnedRecord(record, email, owner?.id)) return false;
    const found = await api.entities[ENTITY_NAMES[kind]].filter({ id: record.id, created_by: email }, '-updated_date', 2);
    return Array.isArray(found) && found.length === 1 && found[0]?.id === record.id &&
      canReviewOwnedRecord(found[0], email, owner?.id) && recordSignature(kind, found[0]) === recordSignature(kind, record);
  } catch { return false; }
}
