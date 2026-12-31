// Print-only projection of the already owner-scoped storage-zone model.
// Internal IDs, links, actor details and unrelated private metadata are not
// serialized. Recorded location labels/positions appear only after explicit choice.
const text = value => typeof value === 'string' ? value.trim() : '';
const knownPosition = new Set(['shelf', 'tray', 'drawer', 'section']);
const documentedLocationKinds = new Set(['position', 'location', 'legacy']);
export const MAX_STORAGE_LABELS = 120;

function zoneTitle(zone, t) {
  if (!documentedLocationKinds.has(zone?.kind)) return '';
  if (zone.kind !== 'position') return text(zone.name);
  return (Array.isArray(zone.positions) ? zone.positions : [])
    .filter(p => knownPosition.has(p?.key) && text(p.value))
    .map(p => t('storageZones.positionLabel', { type: t('storageZones.' + p.key), value: text(p.value) }))
    .join(' · ');
}

export function buildStorageLabelChoices(model, { t, parentName = '' }) {
  const locations = new Map();
  const items = new Map();
  const parent = text(parentName);
  if (parent) locations.set('parent', { key: 'parent', title: parent, location: '' });
  const onlyUnique = values => [...new Set(values.filter(Boolean))].join(' · ');
  for (const zone of Array.isArray(model?.groups) ? model.groups : []) {
    const name = zoneTitle(zone, t);
    if (name && zone.key) {
      const key = 'zone:' + zone.key;
      if (!locations.has(key)) locations.set(key, { key, title: name, location: parent });
    }
    for (const record of Array.isArray(zone.records) ? zone.records : []) {
      const title = text(record.name);
      if (!record.id || !title) continue;
      const key = 'item:' + record.id;
      if (items.has(key)) continue;
      const identity = (Array.isArray(record.identity) ? record.identity : []).map(text).filter(v => v && v !== title);
      const location = zone.kind === 'unavailable' ? '' : onlyUnique([
        parent, name, name ? text(record.position) : '',
      ]);
      items.set(key, {
        key, title, subtitle: onlyUnique(identity), location,
        quantity: typeof record.units === 'number' && Number.isFinite(record.units) && record.units >= 0 ? record.units : null,
      });
    }
  }
  return { locations: [...locations.values()], items: [...items.values()] };
}

export function selectedStorageLabels(choices, selectedKeys) {
  const selected = new Set(selectedKeys);
  return choices.filter(choice => selected.has(choice.key));
}

export function buildStoragePrintLabels(choices, { includeLocation = false, includeQuantity = false }, { t, locale, unit }) {
  if (choices.length > MAX_STORAGE_LABELS) throw new Error('Too many labels for a single sheet');
  const formatter = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 });
  return choices.map(choice => {
    const fields = [];
    if (includeLocation && choice.location) fields.push({ label: t('storageLabels.recordedLocation'), value: choice.location });
    if (includeQuantity && choice.quantity !== null && choice.quantity !== undefined && Number.isFinite(choice.quantity)) {
      fields.push({ label: t('storageLabels.recordedQuantity'), value: formatter.format(choice.quantity) + ' ' + t('storageZones.' + unit) });
    }
    return { title: choice.title, subtitle: choice.subtitle || '', fields };
  });
}
