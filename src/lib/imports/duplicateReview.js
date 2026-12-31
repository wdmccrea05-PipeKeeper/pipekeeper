// Compare only documented variant attributes. Quantity, price, notes and other
// changeable ownership details are conflicts, never evidence of a new variant.
const VARIANT_FIELDS = {
  pipekeeper_pipes: ['bowl_material', 'shape_code'],
  pipekeeper_blends: ['tin_size_oz', 'pouch_size_oz'],
  whiskeykeeper_bottles: ['age', 'abv'],
  cigarkeeper_cigars: ['wrapper', 'cigars_per_package'],
  winekeeper_wines: ['bottle_size'],
};

function normalizedText(value) {
  return String(value ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function normalizedVariant(field, record) {
  let raw = record[field];
  if (field === 'shape_code' && !raw) {
    // Legacy Pipe imports preserve shape_code in the generated metadata line.
    const metadata = String(record.notes || '').split('\n').filter((line) => line.startsWith('Imported metadata: ')).at(-1);
    raw = metadata?.slice('Imported metadata: '.length).split(' | ').find((part) => part.startsWith('shape_code: '))?.slice('shape_code: '.length);
  }

  if (raw == null || raw === '') return null;
  if (['tin_size_oz', 'pouch_size_oz', 'age', 'abv', 'cigars_per_package'].includes(field)) {
    const value = Number(raw);
    return Number.isFinite(value) && value > 0 ? value : null;
  }
  if (field === 'bottle_size') {
    // 0.75 L and 750ml are the same documented volume.
    const size = normalizedText(raw).match(/^(\d+(?:\.\d+)?)\s*(ml|l)$/);
    if (!size) return null;
    return Math.round(Number(size[1]) * (size[2] === 'l' ? 1000 : 1)) || null;
  }
  const value = normalizedText(raw);
  return !value || ['unknown', 'other', 'n/a', 'none'].includes(value) ? null : value;
}

function hasDocumentedVariantDifference(definition, incoming, candidate) {
  return (VARIANT_FIELDS[definition.id] || []).some((field) => {
    const current = normalizedVariant(field, candidate);
    const proposed = normalizedVariant(field, incoming);
    return current != null && proposed != null && current !== proposed;
  });
}

export function addDuplicateCandidate(definition, index, payload, rowNumber = null) {
  const key = definition.duplicateKey(payload);
  if (!key) return;
  const candidates = index.get(key) || [];
  candidates.push({ payload, rowNumber });
  index.set(key, candidates);
}

export function indexDuplicateCandidates(definition, records) {
  const index = new Map();
  (Array.isArray(records) ? records : []).forEach((record) => {
    if (record) addDuplicateCandidate(definition, index, record);
  });
  return index;
}

function conflictingFields(incoming, candidate) {
  return Object.entries(incoming)
    .filter(([field, value]) => {
      if (field === 'created_by' || value == null || value === '') return false;
      if (Array.isArray(value) && value.length === 0) return false;
      return JSON.stringify(value) !== JSON.stringify(candidate[field]);
    })
    .map(([field, value]) => ({
      field,
      existing: candidate[field] ?? null,
      incoming: value,
    }));
}

export function reviewDuplicateCandidates(definition, index, incoming) {
  const candidates = index.get(definition.duplicateKey(incoming)) || [];
  const matches = candidates
    .filter(({ payload }) => !hasDocumentedVariantDifference(definition, incoming, payload))
    .map((candidate) => ({
      ...candidate,
      conflictingValues: conflictingFields(incoming, candidate.payload),
    }));
  // Prefer an exact match over a conflicting record, even when both share the
  // same catalog identity; never choose an arbitrary last record from a Map.
  const match = matches.reduce((best, candidate) => (
    !best || candidate.conflictingValues.length < best.conflictingValues.length ? candidate : best
  ), null);
  return {
    match,
    matchCount: matches.length,
    distinctCount: candidates.length - matches.length,
  };
}
