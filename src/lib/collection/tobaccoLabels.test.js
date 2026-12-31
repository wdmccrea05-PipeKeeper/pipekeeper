import { tobaccoLabelTranslations } from '../../components/i18n/locales/tobaccoLabels.jsx';
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  buildTobaccoLabels, createPrintableTobaccoLabelsHtml, escapeLabelHtml,
  formatLabelDate, formatLabelQuantity, labelChoices, readOwnedLabelContainers,
  selectedLabelChoices,
} from './tobaccoLabels.js';

const labels = {
  manufacturer: 'Maker', quantity: 'Quantity', status: 'Status', open: 'Open',
  cellared: 'Cellared', added: 'Container record added', batch: 'Blend batch',
  production: 'Blend production date', cellarStart: 'Blend cellaring start', unnamedBlend: 'Unnamed blend',
};
const allOptions = { manufacturer: true, quantity: true, status: true, added: true, blendDetails: true };
const blend = {
  id: 'internal-blend', name: 'Collection blend', manufacturer: 'Maker', batch_number: 'ABC',
  production_date: '2025-01-02', cellar_start_date: '2025-03-04', tin_total_quantity_oz: 55,
  storage_note: 'private location', created_by: 'notprinted@example.com',
};
const container = {
  id: 'internal-container', user_email: 'notprinted@example.com', blend_id: 'internal-blend',
  container_name: 'Jar A', quantity_grams: 18.5, is_open: false, created_date: '2025-05-06T01:00:00Z',
};
const config = { locale: 'en-US', labels };
const scope = { blendId: blend.id, email: container.user_email };

test('container label includes only chosen known fields with accurate scope', () => {
  const [model] = buildTobaccoLabels(blend, labelChoices([container], 'Generic'), allOptions, config);
  assert.equal(model.title, blend.name);
  assert.equal(model.subtitle, 'Jar A');
  assert.deepEqual(model.fields, [
    { label: 'Maker', value: 'Maker' }, { label: 'Quantity', value: '18.5 g' },
    { label: 'Status', value: 'Cellared' }, { label: 'Container record added', value: 'May 6, 2025' },
    { label: 'Blend batch', value: 'ABC' }, { label: 'Blend production date', value: 'Jan 2, 2025' },
    { label: 'Blend cellaring start', value: 'Mar 4, 2025' },
  ]);
  const html = createPrintableTobaccoLabelsHtml([model], { title: 'Print labels' });
  assert.ok(!html.includes(container.user_email));
  assert.ok(!html.includes(container.id));
  assert.ok(!html.includes(blend.id));
  assert.ok(!html.includes(blend.storage_note));
  assert.ok(!html.includes('55 g'));
});

test('a generic blend label does not claim container-specific status, amount or date', () => {
  const [model] = buildTobaccoLabels(blend, labelChoices([], 'Generic'), allOptions, config);
  assert.equal(model.subtitle, '');
  assert.deepEqual(model.fields.map(f => f.label), ['Maker', 'Blend batch', 'Blend production date', 'Blend cellaring start']);
});

test('unknown or invalid values are omitted, but a recorded zero is retained', () => {
  const [model] = buildTobaccoLabels({ name: 'Blend' }, labelChoices([{ ...container,
    is_open: null, quantity_grams: 0, created_date: 'invalid',
  }], 'Generic'), allOptions, config);
  assert.deepEqual(model.fields, [{ label: 'Quantity', value: '0 g' }]);
  for (const invalid of [null, undefined, NaN, Infinity, '', false, '  ', 'NaN', -1])
    assert.equal(formatLabelQuantity(invalid), '');
  assert.equal(formatLabelQuantity(12.5, 'de-DE'), '12,5 g');
  assert.equal(formatLabelDate('2025-02-30'), '');
  assert.equal(formatLabelDate('2025-01-01invalid'), '');
  assert.equal(formatLabelDate('2025-01-02'), 'Jan 2, 2025');
});

test('all, subset and no selected containers retain consistent choice identity', () => {
  const choices = labelChoices([container, { ...container, id: 'second', container_name: 'Jar B' }], 'Generic');
  assert.equal(selectedLabelChoices(choices, null).length, 2);
  assert.deepEqual(selectedLabelChoices(choices, ['container:second']).map(row => row.name), ['Jar B']);
  assert.deepEqual(selectedLabelChoices(choices, ['unknown']), []);
  assert.deepEqual(buildTobaccoLabels(blend, selectedLabelChoices(choices, []), allOptions, config), []);
});

test('print sheet escapes all text and excludes executable markup or external resources', () => {
  const malicious = '<img src=https://attacker.invalid/pixel onerror="alert(1)"> & </style><script>evil()</script>';
  const html = createPrintableTobaccoLabelsHtml([{ title: malicious, subtitle: malicious, fields: [{ label: malicious, value: malicious }] }],
    { title: malicious, lang: '" onload="evil()' });
  assert.equal(escapeLabelHtml('&<>"\''), '&amp;&lt;&gt;&quot;&#39;');
  assert.ok(html.includes(escapeLabelHtml(malicious)));
  assert.ok(!html.includes('<script>'));
  assert.ok(!html.includes('<img'));
  assert.ok(!html.includes('onload='));
  assert.ok(html.includes('<html lang="en">'));
  assert.ok(html.includes('default-src \'none\''));
  assert.ok(html.includes('break-inside:avoid'));
});

test('container scope is explicit and cursor paging retrieves every page', async () => {
  const calls = [];
  const second = { ...container, id: 'second' };
  const fake = { filter: async (filter, options) => {
    calls.push([filter, options]);
    return options.cursor
      ? { items: [second], has_more: false }
      : { items: [container], has_more: true, next_cursor: 'next' };
  }};
  assert.deepEqual(await readOwnedLabelContainers(fake, scope), [container, second]);
  assert.deepEqual(calls.map(call => call[0]), [
    { blend_id: blend.id, user_email: container.user_email },
    { blend_id: blend.id, user_email: container.user_email },
  ]);
  assert.equal(calls[1][1].cursor, 'next');
});

test('invalid or leaked records, missing scope and repeated cursors fail closed', async () => {
  await assert.rejects(readOwnedLabelContainers({ filter: async () => [container] }, {}));
  await assert.rejects(readOwnedLabelContainers({ filter: async () => [{ ...container, user_email: 'another@example.com' }] }, scope));
  await assert.rejects(readOwnedLabelContainers({ filter: async () => [{ ...container, blend_id: 'wrong' }] }, scope));
  await assert.rejects(readOwnedLabelContainers({ filter: async () => ({ items: [container], has_more: true }) }, scope));
  await assert.rejects(readOwnedLabelContainers({ filter: async () => ({ items: [container], has_more: true, next_cursor: 'same' }) }, scope));
});

test('legacy array fallback does not silently truncate or loop over a full page', async () => {
  const page = Array.from({ length: 100 }, (_, i) => ({ ...container, id: 'r' + i }));
  const tail = { ...container, id: 'tail' };
  const fake = { filter: async (_scope, sort, _limit, skip) => typeof sort === 'object' ? page : skip === 0 ? page : skip === 100 ? [tail] : [] };
  assert.equal((await readOwnedLabelContainers(fake, scope)).length, 101);
  await assert.rejects(readOwnedLabelContainers({ filter: async () => page }, scope), /progress/);
});

test('legacy default or capped 50-row response does not masquerade as a complete list', async () => {
  const rows = Array.from({ length: 125 }, (_, i) => ({ ...container, id: 'r' + i }));
  const skips = [];
  const fake = { filter: async (_scope, sort, _limit, skip) => {
    if (typeof sort === 'object') return rows.slice(0, 50);
    skips.push(skip);
    return rows.slice(skip, skip + 50);
  }};
  assert.equal((await readOwnedLabelContainers(fake, scope)).length, 125);
  assert.deepEqual(skips, [0, 50, 100, 125]);
});

test('UI is reached in cellar documentation, gates output on fresh scoped data and uses no popup or write API', () => {
  const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
  const docs = read('../../components/tobacco/TobaccoCellarDocumentation.jsx');
  const button = read('../../components/tobacco/TobaccoLabelButton.jsx');
  const sheet = read('../../components/tobacco/TobaccoLabelSheet.jsx');
  const utility = read('./tobaccoLabels.js');
  assert.match(docs, /<TobaccoLabelButton blend=\{blend\} user=\{user\}/);
  assert.match(button, /if \(!blend\?\.id \|\| !user\?\.email\) return null/);
  assert.match(button, /<DialogTrigger asChild>/);
  assert.match(sheet, /queryKey: \['tobacco-label-containers', email, blend\.id\]/);
  assert.match(sheet, /query\.isPending \|\| query\.isFetching/);
  assert.match(sheet, /query\.isError/);
  assert.match(sheet, /if \(!labels\.length\) return/);
  assert.equal((sheet.match(/disabled=\{!labels\.length\}/g) || []).length, 2);
  assert.ok(!sheet.includes('window.open'));
  assert.ok(!utility.includes('window.open'));
  assert.ok(!sheet.includes('.create('));
  assert.ok(!sheet.includes('.update('));
  assert.ok(!sheet.includes('.delete('));
});

test('all supported locales define every label string and interpolation marker', () => {
  const expected = Object.keys(tobaccoLabelTranslations.en.tobaccoLabels);
  assert.equal(Object.keys(tobaccoLabelTranslations).length, 10);
  for (const { tobaccoLabels: pack } of Object.values(tobaccoLabelTranslations)) {
    assert.deepEqual(Object.keys(pack), expected);
    assert.ok(Object.values(pack).every(value => typeof value === 'string' && value.length > 0));
    assert.ok(pack.selectedCount.includes('{count}'));
  }
});

test('legacy SDK options rejection falls back to scoped positional paging', async () => {
  const fake = { filter: async (filter, sort, limit, skip) => {
    assert.deepEqual(filter, { blend_id: blend.id, user_email: container.user_email });
    if (typeof sort === 'object') throw new Error('unsupported signature');
    assert.equal(sort, 'id');
    return skip === 0 ? [container] : [];
  }};
  assert.deepEqual(await readOwnedLabelContainers(fake, scope), [container]);
});

test('unending pagination fails rather than printing a truncated sheet', async () => {
  const fake = { filter: async (filter, sort, limit, skip) => typeof sort === 'object'
    ? [] : [{ ...container, id: 'container-' + skip }] };
  await assert.rejects(readOwnedLabelContainers(fake, scope), /pagination limit/);
});

test('label dialog uses readable dark-surface colors and a viewport-bounded mobile layout', () => {
  for (const f of ['TobaccoLabelOptions','TobaccoLabelPreview','TobaccoLabelSelection','TobaccoLabelSheet']) {
    const source = readFileSync('src/components/tobacco/' + f + '.jsx', 'utf8');
    assert.ok(!source.includes('text-muted-foreground'));
    assert.ok(!source.includes('text-foreground'));
    assert.ok(source.includes('text-[#D0C7B6]'));
  }
  const source = readFileSync('src/components/tobacco/TobaccoLabelButton.jsx', 'utf8');
  assert.ok(source.includes('max-h-[calc(100dvh-2rem)]'));
  assert.ok(source.includes('p-4 sm:p-7'));
});
