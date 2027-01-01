import { test } from 'vitest';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { storageLabelTranslations } from '../../components/i18n/locales/storageLabels.jsx';
import { buildWineZones, buildHumidorZones } from './storageZones.js';
import { buildStorageLabelChoices, selectedStorageLabels, buildStoragePrintLabels, MAX_STORAGE_LABELS } from './storageLabels.js';
import { createPrintableTobaccoLabelsHtml } from './tobaccoLabels.js';

const t = (key, vars) => key === 'storageZones.positionLabel' ? vars.type + ': ' + vars.value : ({
  'storageZones.shelf': 'Shelf', 'storageZones.tray': 'Tray',
  'storageLabels.recordedLocation': 'Recorded location',
  'storageLabels.recordedQuantity': 'Recorded quantity',
  'storageZones.sticks': 'cigars', 'storageZones.bottles': 'bottles',
}[key] || key);
const config = { t, locale: 'en-US', unit: 'bottles' };
const location = { id: 'private-location-id', module: 'wine', name: 'Rack A', created_by: 'owner@example.com', notes: 'Private home address' };
const wine = {
  id: 'private-record-id', name: 'Vintage wine', producer: 'Producer', vintage: 2020, bottle_size: '750 ml',
  quantity: 3, storage_location_id: location.id, cellar_location: 'Shelf 2',
  created_by: 'owner@example.com', notes: 'Private note', photos: ['https://example.invalid/private.jpg'],
};

test('wine label identity uses saved producer, vintage and format; location and quantity are opt-in', () => {
  const model = buildWineZones([wine], [location]);
  const choices = buildStorageLabelChoices(model, { t });
  assert.equal(choices.locations.length, 1);
  assert.equal(choices.locations[0].title, 'Rack A');
  assert.equal(choices.items.length, 1);
  assert.equal(choices.items[0].subtitle, 'Producer · 2020 · 750 ml');
  assert.deepEqual(buildStoragePrintLabels(choices.items, {}, config), [{
    title: 'Vintage wine', subtitle: 'Producer · 2020 · 750 ml', fields: [],
  }]);
  assert.deepEqual(buildStoragePrintLabels(choices.items, { includeLocation: true, includeQuantity: true }, config)[0].fields, [
    { label: 'Recorded location', value: 'Rack A · Shelf 2' },
    { label: 'Recorded quantity', value: '3 bottles' },
  ]);
});

test('cigar labels use the actual brand, vitola and documented position', () => {
  const humidor = { id: 'h1', name: 'Cabinet A' };
  const model = buildHumidorZones(humidor, [
    { id: 'c1', name: 'Recorded cigar', brand: 'Brand', vitola: 'Toro', humidor_id: 'h1', humidor_shelf: 'A', humidor_tray: 'Top', quantity: 2, cigars_per_package: 5 },
    { id: 'wrong', name: 'Other cigar', humidor_id: 'h2', singles_equivalent: 10 },
  ]);
  const choices = buildStorageLabelChoices(model, { t, parentName: humidor.name });
  assert.equal(choices.locations.length, 2);
  assert.equal(choices.locations[0].title, 'Cabinet A');
  assert.equal(choices.locations[1].title, 'Shelf: A · Tray: Top');
  assert.equal(choices.items[0].subtitle, 'Brand · Toro');
  assert.equal(choices.items[0].location, 'Cabinet A · Shelf: A · Tray: Top');
  assert.equal(choices.items[0].quantity, 10);
});

test('owned empty humidors and empty named wine locations can have genuine location labels', () => {
  const humidor = { id: 'h1', name: 'Empty cabinet' };
  assert.deepEqual(buildStorageLabelChoices(buildHumidorZones(humidor, []), { t, parentName: humidor.name }).locations,
    [{ key: 'parent', title: 'Empty cabinet', location: '' }]);
  assert.equal(buildStorageLabelChoices(buildWineZones([], [location]), { t }).locations.length, 1);
});

test('unassigned and inaccessible locations never become invented labels or disclose reference IDs', () => {
  const unavailable = { ...wine, storage_location_id: 'another-private-location-id', cellar_location: 'Private unavailable note' };
  const unassigned = { ...wine, id: 'w2', storage_location_id: '', cellar_location: '', quantity: null };
  const choices = buildStorageLabelChoices(buildWineZones([unavailable, unassigned], []), { t });
  assert.equal(choices.locations.length, 0);
  assert.equal(choices.items.length, 2);
  assert.ok(choices.items.every(choice => !choice.location));
  const labels = buildStoragePrintLabels(choices.items, { includeLocation: true, includeQuantity: true }, config);
  assert.ok(!JSON.stringify(labels).includes('another-private-location-id'));
  assert.ok(!JSON.stringify(labels).includes('Private unavailable note'));
  assert.deepEqual(labels[1].fields, []);
});

test('zero-inventory and archived records do not get an occupied-item label, quantity is never invented', () => {
  const model = buildWineZones([
    { ...wine, id: 'zero', name: 'Zero', quantity: 0 },
    { ...wine, id: 'archive', name: 'Archived', is_archived: true },
    { ...wine, id: 'unknown', name: 'Unknown', quantity: null },
  ], [location]);
  const choices = buildStorageLabelChoices(model, { t });
  assert.deepEqual(choices.items.map(item => item.title), ['Unknown']);
  assert.deepEqual(buildStoragePrintLabels(choices.items, { includeQuantity: true }, config)[0].fields, []);
});

test('selection is restricted to current eligible keys; duplicate record entries do not create duplicate labels', () => {
  const model = buildWineZones([wine, wine], [location]);
  const choices = buildStorageLabelChoices(model, { t });
  assert.equal(choices.items.length, 1);
  assert.deepEqual(selectedStorageLabels(choices.items, ['old-item', 'item:' + wine.id, 'item:' + wine.id]), choices.items);
  assert.deepEqual(selectedStorageLabels(choices.items, ['old-item']), []);
  assert.throws(() => buildStoragePrintLabels(Array.from({ length: MAX_STORAGE_LABELS + 1 }, () => choices.items[0]), {}, config), /Too many/);
});

test('print model excludes internal IDs and private metadata and inert HTML escapes selected names', () => {
  const payload = '<img src=x onerror="alert(1)"><script>evil()</script>';
  const malicious = { ...wine, name: payload };
  const choices = buildStorageLabelChoices(buildWineZones([malicious], [location]), { t });
  const labels = buildStoragePrintLabels(choices.items, { includeLocation: true, includeQuantity: true }, config);
  const html = createPrintableTobaccoLabelsHtml(labels, { title: 'Print labels' });
  for (const privateValue of [location.id, wine.id, wine.created_by, wine.notes, location.notes, wine.photos[0]]) {
    assert.ok(!JSON.stringify(labels).includes(privateValue));
    assert.ok(!html.includes(privateValue));
  }
  assert.ok(!html.includes('<img'));
  assert.ok(!html.includes('<script>'));
  assert.ok(html.includes('&lt;img'));
  assert.ok(html.includes('default-src \'none\''));
});

test('multiple chosen labels produce one label per record, not one per physical unit', () => {
  const model = buildWineZones([wine, { ...wine, id: 'w2', name: 'Another wine', quantity: 7 }], [location]);
  const choices = buildStorageLabelChoices(model, { t });
  const labels = buildStoragePrintLabels(choices.items, { includeQuantity: true }, config);
  assert.equal(labels.length, 2);
  assert.equal(labels[1].fields[0].value, '7 bottles');
});

test('print integration is opt-in on fresh owner-scoped maps, local only, and selections remain explicit', () => {
  const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
  const grid = read('../../components/collection/StorageZoneGrid.jsx');
  const editor = read('../../components/collection/StorageZoneLabels.jsx');
  const wineMap = read('../../components/wine/WineStorageZonesButton.jsx');
  const cigarMap = read('../../components/cigars/HumidorDetailDialog.jsx');
  assert.match(grid, /allowLabels = false/);
  assert.match(grid, /allowLabels && showLabels && <StorageZoneLabels/);
  assert.match(wineMap, /readOwnedStorageRecords\(base44.entities.Wine, user\)/);
  assert.match(wineMap, /query.isError/);
  assert.match(wineMap, /<StorageZoneGrid model=\{query.data.model\} detailPath="\/WineDetail" allowLabels/);
  assert.match(cigarMap, /readOwnedStorageRecords\(base44.entities.Cigar, user/);
  assert.match(cigarMap, /<StorageZoneGrid model=\{model\} detailPath="\/CigarDetail" allowLabels/);
  assert.match(editor, /const \[selectedKeys, setSelectedKeys\] = useState\(\[\]\)/);
  assert.match(editor, /const \[includeLocation, setIncludeLocation\] = useState\(false\)/);
  assert.equal((editor.match(/disabled=\{!labels.length\}/g) || []).length, 2);
  assert.ok(!editor.includes('base44'));
  assert.ok(!editor.includes('window.open'));
});

test('all 10 supported languages provide complete print strings and a label-limit interpolation', async () => {
  assert.equal(Object.keys(storageLabelTranslations).length, 10);
  const keys = Object.keys(storageLabelTranslations.en.storageLabels);
  for (const { storageLabels } of Object.values(storageLabelTranslations)) {
    assert.deepEqual(Object.keys(storageLabels), keys);
    assert.ok(Object.values(storageLabels).every(value => typeof value === 'string' && value.trim()));
    assert.ok(storageLabels.limit.includes('{count}'));
  }
});

test('pipe and whiskey labels omit private record identifiers and retain documented identity', async () => {
  const {buildPipeZones,buildWhiskeyZones}=await import('./storageZones.js');
  for(const [build,module,identity,expected] of [
    [buildPipeZones,'pipes',{maker:'Maker',shape:'Author'},'Maker · Author'],
    [buildWhiskeyZones,'whiskey',{distillery:'Distillery',bottle_size:'750ml'},'Distillery · 750ml']
  ]){
    const model=build([{id:'private-id',name:'Item',storage_location_id:'private-rack',...identity}], [{id:'private-rack',module,name:'Cabinet'}]);
    const choices=buildStorageLabelChoices(model,{t});
    const labels=buildStoragePrintLabels(choices.items,{},config);
    assert.equal(labels[0].subtitle,expected);
    assert.equal(labels[0].fields.length,0);
    assert.ok(!JSON.stringify(labels).includes('private-'));
  }
});
