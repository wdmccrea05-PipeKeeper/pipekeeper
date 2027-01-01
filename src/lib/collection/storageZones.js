// A logical view of *documented* zones, not a physical floor plan or slot map.
const text = value => typeof value === 'string' ? value.trim() : '';
const count = value => {
  if (typeof value !== 'number' && !(typeof value === 'string' && /^\d+(?:\.\d+)?$/.test(value.trim()))) return null;
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? n : null;
};
const active = row => row && !row.is_archived && (!row.lifecycle_status || row.lifecycle_status === 'active');
const POSITIONS = [
  ['shelf', 'humidor_shelf'], ['tray', 'humidor_tray'],
  ['drawer', 'humidor_drawer'], ['section', 'humidor_section'],
];

export function documentedCigarSticks(row) {
  const singles = count(row.singles_equivalent);
  if (singles !== null) return singles;
  if (['partial_box', 'partial_pack'].includes(row.unit_type)) return null;
  const quantity = count(row.quantity);
  if (quantity === null) return null;
  if (quantity === 0) return 0;
  const perPackage = count(row.cigars_per_package);
  if (perPackage !== null && perPackage > 0) return quantity * perPackage;
  return row.unit_type === 'single' ? quantity : null;
}

function zone(key, kind, { name = '', positions = [], capacity = null } = {}) {
  return { key, kind, name, positions, capacity, units: 0, unknown: 0, records: [] };
}
function append(target, row, units, position = '', identity = []) {
  if (units === 0) return;
  if (units === null) target.unknown += 1;
  else target.units += units;
  target.records.push({ id: row.id, name: text(row.name), units, position, identity: identity.filter(Boolean) });
}
function groupsResult(groups, unit, capacity = null) {
  const list = [...groups.values()]
    .sort((a, b) => (a.kind === 'unassigned') - (b.kind === 'unassigned') ||
      (a.kind === 'unavailable') - (b.kind === 'unavailable') || a.key.localeCompare(b.key));
  return {
    groups: list,
    unit,
    units: list.reduce((sum, group) => sum + group.units, 0),
    unknown: list.reduce((sum, group) => sum + group.unknown, 0),
    capacity,
  };
}

export function buildHumidorZones(humidor, cigars = []) {
  const groups = new Map();
  for (const row of cigars) {
    if (!active(row) || row.humidor_id !== humidor?.id) continue;
    const units = documentedCigarSticks(row);
    if (units === 0) continue;
    const parts = POSITIONS.map(([key, field]) => ({ key, value: text(row[field]) })).filter(part => part.value);
    const key = parts.length ? JSON.stringify(parts) : 'positionUnknown';
    if (!groups.has(key)) groups.set(key, zone(key, parts.length ? 'position' : 'unassigned', { positions: parts }));
    append(groups.get(key), row, units, '', [text(row.brand), text(row.vitola)]);
  }
  return groupsResult(groups, 'sticks', count(humidor?.capacity_count));
}

export function buildWineZones(wines = [], locations = []) {
  const groups = new Map();
  const wineLocations = locations.filter(location => location?.id && ['wine', 'shared'].includes(location.module));
  const byId = new Map(wineLocations.map(location => [location.id, location]));
  for (const location of wineLocations) {
    const key = 'location:' + location.id;
    groups.set(key, zone(key, 'location', {
      name: text(location.name),
      // Shared locations may hold other modules' inventory, so their capacity
      // cannot be interpreted as a wine-only occupancy percentage.
      capacity: location.module === 'wine' ? count(location.capacity_count) : null,
    }));
  }
  for (const row of wines) {
    if (!active(row)) continue;
    const units = count(row.quantity);
    if (units === 0) continue;
    const note = text(row.cellar_location);
    const vintage = count(row.vintage);
    const identity = [text(row.producer), vintage !== null && Number.isInteger(vintage) && vintage > 0 ? String(vintage) : '', text(row.bottle_size)];
    let key, kind, name;
    if (row.storage_location_id) {
      if (byId.has(row.storage_location_id)) {
        append(groups.get('location:' + row.storage_location_id), row, units, note, identity);
        continue;
      }
      key = 'unavailable'; kind = 'unavailable';
    } else if (note) {
      key = 'legacy:' + note; kind = 'legacy'; name = note;
    } else {
      key = 'unassigned'; kind = 'unassigned';
    }
    if (!groups.has(key)) groups.set(key, zone(key, kind, { name }));
    append(groups.get(key), row, units, kind === 'unavailable' ? note : '', identity);
  }
  return groupsResult(groups, 'bottles');
}

// Pipe inventory has one physical item per active record. Only owner-scoped
// locations supplied by the caller are eligible; shared capacity is unknown.
export function buildPipeZones(pipes = [], locations = []) {
  const groups = new Map();
  for (const location of locations) {
    if (!location?.id || !['pipes','shared'].includes(location.module)) continue;
    const key = 'location:' + location.id;
    groups.set(key, zone(key, 'location', {name:text(location.name),capacity:location.module==='pipes'?count(location.capacity_count):null}));
  }
  for (const row of pipes) {
    if (!active(row)) continue;
    const assigned = 'location:' + row.storage_location_id;
    const key = row.storage_location_id ? (groups.has(assigned)?assigned:'unavailable') : 'unassigned';
    if (!groups.has(key)) groups.set(key,zone(key,key));
    append(groups.get(key),row,1,'',[text(row.maker),text(row.shape)]);
  }
  return groupsResult(groups,'pipes');
}


// A bottle record represents a physical container, not its liquid volume.
// Empty active bottles remain identifiable until the collector archives them.
export function buildWhiskeyZones(bottles = [], locations = []) {
  const groups = new Map();
  for (const location of locations) {
    if (!location?.id || !['whiskey','shared'].includes(location.module)) continue;
    const key = 'location:' + location.id;
    groups.set(key, zone(key, 'location', {name:text(location.name),capacity:location.module==='whiskey'?count(location.capacity_count):null}));
  }
  for (const row of bottles) {
    if (!active(row)) continue;
    const assigned = 'location:' + row.storage_location_id;
    const key = row.storage_location_id ? (groups.has(assigned)?assigned:'unavailable') : 'unassigned';
    if (!groups.has(key)) groups.set(key,zone(key,key));
    append(groups.get(key),row,1,'',[text(row.distillery),text(row.bottle_size)]);
  }
  return groupsResult(groups,'bottles');
}
