import { test } from 'vitest';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { storageZoneTranslations } from '../../components/i18n/locales/storageZones.jsx';
import {
  readOwnedStorageRecords, isOwnedStorageRecord, requireOwnedStorageRecord, buildHumidorAssignmentPatch,
  changeHumidorForm, buildHumidorFormPatch, deleteEmptyOwnedHumidor,
} from './storageScope.js';
import { buildHumidorZones, buildWineZones, documentedCigarSticks } from './storageZones.js';

const user = { id: 'u1', email: 'me@example.com', role: 'admin' };
const owned = { created_by_id: user.id, created_by: user.email };
const cigar = { id: 'c1', name: 'Recorded cigar', humidor_id: 'h1', humidor_shelf: 'A', ...owned };
const humidor = { id: 'h1', name: 'Humidor A', created_by: user.email, capacity_count: 40 };
const wine = { id: 'w1', name: 'Wine', quantity: 2, ...owned };
const match = (row, filter) => Object.entries(filter).every(([key, val]) =>
  Array.isArray(val?.$in) ? val.$in.includes(row[key]) : row[key] === val
);
function mockEntity(rows, cap = 50) {
  const calls = [];
  return {
    calls,
    filter: async (filter, sort, limit, skip) => {
      calls.push({ filter, sort, limit, skip });
      return rows.filter(row => match(row, filter)).slice(skip, skip + Math.min(limit, cap));
    },
    delete: async id => { calls.push({ deleted: id }); },
  };
}

test('strict paging reads past capped 50-row pages and deduplicates owner queries', async () => {
  const records = Array.from({ length: 125 }, (_, i) => ({ ...cigar, id: 'c' + i }));
  records.push({ ...cigar, id: 'legacy', created_by_id: undefined });
  const entity = mockEntity(records);
  const result = await readOwnedStorageRecords(entity, user);
  assert.equal(result.length, 126);
  assert.deepEqual(entity.calls.slice(0, 4).map(call => call.skip), [0, 50, 100, 125]);
  assert.equal(entity.calls.filter(call => call.filter.created_by === user.email).length, 4);
});

test('admin cannot use broad RLS to include another owner, including conflicting legacy email', async () => {
  const other = { ...cigar, id: 'other', created_by_id: 'u2' };
  const result = await readOwnedStorageRecords(mockEntity([cigar, other]), user);
  assert.deepEqual(result, [cigar]);
  assert.equal(isOwnedStorageRecord(other, user), false);
  assert.equal(isOwnedStorageRecord({ ...cigar, created_by_id: undefined }, user), true);
  assert.equal(isOwnedStorageRecord({ ...cigar, created_by_id: undefined }, user, 'id'), false);
  await assert.rejects(requireOwnedStorageRecord(mockEntity([other]), user, 'other'));
});

test('fail closed on malformed responses, query failures, repeated pages or out-of-scope rows', async () => {
  const bad = result => ({ filter: async () => result });
  await assert.rejects(readOwnedStorageRecords(bad({ items: [] }), user));
  await assert.rejects(readOwnedStorageRecords(bad([cigar]), user), /repeated/);
  await assert.rejects(readOwnedStorageRecords(bad([{ ...cigar, id: 'bad', created_by: 'other@example.com', created_by_id: 'u2' }]), user), /scope/);
  await assert.rejects(readOwnedStorageRecords(bad([cigar]), user, { where: { humidor_id: 'h2' } }), /scope/);
  await assert.rejects(readOwnedStorageRecords({ filter: async () => { throw new Error('offline'); } }, user));
  await assert.rejects(readOwnedStorageRecords(mockEntity([]), { email: user.email }));
});

test('email-owned locations and ID-owned activity use explicit appropriate predicates', async () => {
  const locations = mockEntity([humidor, { ...humidor, id: 'other', created_by: 'other@example.com' }]);
  assert.deepEqual(await readOwnedStorageRecords(locations, user, { ownerMode: 'email' }), [humidor]);
  assert.deepEqual(locations.calls[0].filter, { created_by: user.email });
  const activities = mockEntity([{ id: 'event', created_by_id: user.id, actor_email: 'historic@example.com' }]);
  assert.equal((await readOwnedStorageRecords(activities, user, { ownerMode: 'id' })).length, 1);
  assert.deepEqual(activities.calls[0].filter, { created_by_id: user.id });
});

test('moving to a different humidor or unassigning clears all stale position fields', () => {
  const cleared = { humidor_tray: null, humidor_shelf: null, humidor_drawer: null, humidor_section: null };
  assert.deepEqual(buildHumidorAssignmentPatch(cigar, 'h2'), { humidor_id: 'h2', ...cleared });
  assert.deepEqual(buildHumidorAssignmentPatch(cigar, null), { humidor_id: null, ...cleared });
  assert.deepEqual(buildHumidorAssignmentPatch(cigar, 'h1'), { humidor_id: 'h1' });
});

test('editing a new destination resets form fields, saving persists deliberate blank values', () => {
  const changed = changeHumidorForm(cigar, 'h2');
  assert.equal(changed.humidor_shelf, '');
  const patch = buildHumidorFormPatch({ ...changed, humidor_tray: 'new tray' }, cigar);
  assert.deepEqual(patch, { humidor_id: 'h2', humidor_tray: 'new tray', humidor_shelf: null, humidor_drawer: null, humidor_section: null });
  assert.deepEqual(buildHumidorFormPatch(cigar, cigar), {});
  assert.equal(buildHumidorFormPatch(changeHumidorForm(cigar, 'none'), cigar).humidor_id, null);
});

test('humidor deletion never detaches assigned records, even archived or zero-quantity', async () => {
  const locations = mockEntity([humidor]);
  const records = mockEntity([{ ...cigar, lifecycle_status: 'archived', quantity: 0 }]);
  const result = await deleteEmptyOwnedHumidor({ HumidorLocation: locations, Cigar: records }, user, humidor.id);
  assert.deepEqual(result, { deleted: false, assigned: 1 });
  assert.ok(!locations.calls.some(call => call.deleted));
});

test('empty owned humidor can be removed; failed complete check or unowned location cannot', async () => {
  const locations = mockEntity([humidor]);
  assert.deepEqual(await deleteEmptyOwnedHumidor({ HumidorLocation: locations, Cigar: mockEntity([]) }, user, humidor.id),
    { deleted: true, assigned: 0 });
  assert.equal(locations.calls.at(-1).deleted, humidor.id);
  const failed = mockEntity([humidor]);
  await assert.rejects(deleteEmptyOwnedHumidor({ HumidorLocation: failed, Cigar: { filter: async () => { throw new Error('offline'); } } }, user, humidor.id));
  assert.ok(!failed.calls.some(call => call.deleted));
  await assert.rejects(deleteEmptyOwnedHumidor({ HumidorLocation: mockEntity([{ ...humidor, created_by: 'other@example.com' }]), Cigar: mockEntity([]) }, user, humidor.id));
});

test('cigar units distinguish packages and partial packages from undocumented amounts', () => {
  assert.equal(documentedCigarSticks({ unit_type: 'box', quantity: 2, cigars_per_package: 20 }), 40);
  assert.equal(documentedCigarSticks({ unit_type: 'partial_box', quantity: 1, cigars_per_package: 20, singles_equivalent: 3 }), 3);
  assert.equal(documentedCigarSticks({ unit_type: 'partial_box', quantity: 1, cigars_per_package: 20 }), null);
  assert.equal(documentedCigarSticks({ unit_type: 'box', quantity: 2 }), null);
  assert.equal(documentedCigarSticks({ unit_type: 'single', quantity: 3 }), 3);
  assert.equal(documentedCigarSticks({ singles_equivalent: 0, quantity: 2 }), 0);
  assert.equal(documentedCigarSticks({ quantity: '' }), null);
});

test('humidor zones use exact recorded positions and never invent occupied slots', () => {
  const rows = [
    { ...cigar, singles_equivalent: 20 }, { ...cigar, id: 'c2', singles_equivalent: 5 },
    { ...cigar, id: 'c3', humidor_shelf: '', humidor_drawer: '', quantity: null },
    { ...cigar, id: 'c4', humidor_id: 'h2', singles_equivalent: 30 },
    { ...cigar, id: 'c5', singles_equivalent: 0 }, { ...cigar, id: 'c6', is_archived: true, singles_equivalent: 10 },
  ];
  const model = buildHumidorZones(humidor, rows);
  assert.equal(model.units, 25);
  assert.equal(model.capacity, 40);
  assert.equal(model.unknown, 1);
  assert.equal(model.groups.length, 2);
  assert.deepEqual(model.groups[0].positions, [{ key: 'shelf', value: 'A' }]);
  assert.equal(model.groups[0].records.length, 2);
  assert.equal(model.groups.find(group => group.kind === 'unassigned').unknown, 1);
});

test('wine zones keep exact legacy labels, named locations, missing locations and unassigned distinct', () => {
  const locations = [
    { id: 'l1', module: 'wine', name: 'Rack A', capacity_count: 10 },
    { id: 'l2', module: 'shared', name: 'Shared cabinet', capacity_count: 30 },
    { id: 'l3', module: 'wine', name: 'Empty rack', capacity_count: 5 },
    { id: 'l4', module: 'pipes', name: 'Pipe rack' },
  ];
  const rows = [
    { ...wine, storage_location_id: 'l1', cellar_location: 'Shelf 2' },
    { ...wine, id: 'w2', quantity: 3, cellar_location: 'Rack B, Bin C' },
    { ...wine, id: 'w3', storage_location_id: 'unknown-private-id', quantity: 1 },
    { ...wine, id: 'w4', quantity: null },
    { ...wine, id: 'w5', quantity: 0, cellar_location: 'No inventory' },
    { ...wine, id: 'w6', lifecycle_status: 'transferred', quantity: 10 },
  ];
  const model = buildWineZones(rows, locations);
  assert.equal(model.units, 6);
  assert.equal(model.unknown, 1);
  assert.equal(model.groups.find(group => group.kind === 'legacy').name, 'Rack B, Bin C');
  assert.equal(model.groups.find(group => group.key === 'location:l1').records[0].position, 'Shelf 2');
  assert.equal(model.groups.find(group => group.key === 'location:l2').capacity, null);
  assert.equal(model.groups.find(group => group.key === 'location:l3').records.length, 0);
  assert.ok(!JSON.stringify(model).includes('unknown-private-id'));
  assert.ok(!JSON.stringify(model).includes('Pipe rack'));
  assert.ok(!JSON.stringify(model).includes(user.email));
});

test('active UI integration uses scoped data, clears old positions, gates errors, and adds no new route', () => {
  const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
  const list = read('../../pages/Cigars.jsx');
  const detail = read('../../pages/CigarDetail.jsx');
  const form = read('../../components/cigars/CigarForm.jsx');
  const manager = read('../../components/cigars/HumidorManager.jsx');
  const dialog = read('../../components/cigars/HumidorDetailDialog.jsx');
  const wineList = read('../../pages/Wines.jsx');
  const wineMap = read('../../components/wine/WineStorageZonesButton.jsx');
  assert.match(list, /buildHumidorAssignmentPatch\(current, humidorId\)/);
  assert.match(list, /buildHumidorAssignmentPatch\(cigar, humidorId\)/);
  assert.match(detail, /buildHumidorAssignmentPatch\(current, val\)/);
  assert.match(form, /buildHumidorFormPatch\(form, cigar \|\| \{\}\)/);
  assert.match(manager, /deleteEmptyOwnedHumidor\(base44.entities, authAccount, id\)/);
  assert.match(dialog, /<StorageZoneGrid model=\{model\} detailPath="\/CigarDetail"/);
  assert.match(dialog, /inventory.isError/);
  assert.match(wineList, /<WineStorageZonesButton user=\{authAccount\}/);
  assert.match(wineMap, /readOwnedStorageRecords\(base44.entities.Wine, user\)/);
  assert.match(wineMap, /query.isError/);
  for (const source of [list, detail, form, manager, wineList]) {
    assert.match(source, /const \{ user, authAccount \} = useCurrentUser/);
    assert.doesNotMatch(source, /(?:readOwnedStorageRecords|requireOwnedStorageRecord)\(base44\.entities\.\w+, user[,) ]/);
  }
  assert.match(detail, /<CigarStoragePanel[^>]+user=\{authAccount\}/);
  assert.match(manager, /<HumidorDetailDialog[\s\S]*?user=\{authAccount\}/);
});

test('all 10 locales define nonempty strings and required placeholders', async () => {
  assert.equal(Object.keys(storageZoneTranslations).length, 10);
  const expected = Object.keys(storageZoneTranslations.en.storageZones);
  for (const { storageZones } of Object.values(storageZoneTranslations)) {
    assert.deepEqual(Object.keys(storageZones), expected);
    assert.ok(Object.values(storageZones).every(value => typeof value === 'string' && value));
    assert.ok(storageZones.documentedUnits.includes('{count}') && storageZones.documentedUnits.includes('{unit}'));
    assert.ok(storageZones.deleteBlocked.includes('{count}'));
    assert.ok(storageZones.positionLabel.includes('{type}') && storageZones.positionLabel.includes('{value}'));
  }
});

test('pipe storage counts active records and hides inaccessible or other-module locations', async () => {
  const {buildPipeZones}=await import('./storageZones.js');
  const model=buildPipeZones([{id:'p',name:'Pipe',maker:'Maker',shape:'Author',storage_location_id:'rack'},{id:'q',name:'Other',storage_location_id:'wine'},{id:'r',name:'Loose'},{id:'a',is_archived:true}], [{id:'rack',name:'Rack',module:'pipes',capacity_count:10},{id:'wine',name:'Private wine',module:'wine'}]);
  assert.equal(model.units,3);
  assert.equal(model.groups.find(g=>g.key==='location:rack').capacity,10);
  assert.equal(model.groups.find(g=>g.kind==='unavailable').records.length,1);
  assert.ok(!JSON.stringify(model).includes('Private wine'));
});


test('whiskey storage counts containers rather than fill volume and excludes archived records', async () => {
  const {buildWhiskeyZones}=await import('./storageZones.js');
  const model=buildWhiskeyZones([{id:'a',name:'Empty bottle',fill_level:'Empty',storage_location_id:'shared'},{id:'b',name:'Full bottle',fill_level:'Full',storage_location_id:'shared'},{id:'c',is_archived:true},{id:'d',name:'Unassigned'},{id:'e',name:'Wrong location',storage_location_id:'wine'}],[{id:'shared',module:'shared',name:'Cabinet',capacity_count:12},{id:'wine',module:'wine',name:'Private cellar'}]);
  assert.equal(model.units,4);
  assert.equal(model.groups.find(g=>g.key==='location:shared').units,2);
  assert.equal(model.groups.find(g=>g.key==='location:shared').capacity,null);
  assert.equal(model.groups.find(g=>g.kind==='unavailable').units,1);
  assert.ok(!JSON.stringify(model).includes('Private cellar'));
});
