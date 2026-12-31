/**
 * Local, print-only labels. The model deliberately carries no internal IDs,
 * owner details, storage notes, links, or blend-wide quantity estimates.
 */
const PAGE_SIZE = 100;
const MAX_PAGES = 500;
const GENERIC_LABEL_KEY = 'blend';
const isSavedContainer = (row) => typeof row?.id === 'string' && row.id.length > 0;
const text = (value) => typeof value === 'string' ? value.trim() : '';

export async function readOwnedLabelContainers(entity, { blendId, email }) {
  if (!blendId || !email) throw new Error('Missing label container scope');
  const scope = { blend_id: blendId, user_email: email };
  const rows = new Map();
  const cursorHistory = new Set();
  const add = (records) => {
    for (const row of records) {
      // Fail closed, including for accounts with broader administrator RLS.
      if (!isSavedContainer(row) || row.blend_id !== blendId || row.user_email !== email) {
        throw new Error('Container response does not match label scope');
      }
      rows.set(row.id, row);
    }
  };
  let page;
  try { page = await entity.filter(scope, { sort: 'id', limit: PAGE_SIZE }); }
  catch { page = []; } // Legacy SDKs may reject the options-object signature.
  if (Array.isArray(page)) {
    // An array can be the SDK's default (e.g. 50 records) even if our
    // options-object limit was 100. Never infer completeness from its length.
    // Restart with explicit positional paging; advance by the actual number
    // returned and stop only on an empty page, even if a server caps page size.
    let skip = 0;
    for (let pageNumber = 0; pageNumber < MAX_PAGES; pageNumber++) {
      const batch = await entity.filter(scope, 'id', PAGE_SIZE, skip);
      if (!Array.isArray(batch)) throw new Error('Invalid container response');
      if (!batch.length) return [...rows.values()];
      const count = rows.size;
      add(batch);
      if (rows.size !== count + batch.length) throw new Error('Container paging made no progress or repeated records');
      skip += batch.length;
    }
    throw new Error('Container pagination limit reached');
  }
  for (let pageNumber = 0; pageNumber < MAX_PAGES; pageNumber++) {
    if (!Array.isArray(page?.items)) throw new Error('Invalid container response');
    add(page.items);
    if (page.has_more === false || (!page.has_more && !page.next_cursor)) return [...rows.values()];
    const cursor = page.next_cursor;
    if (!cursor || cursorHistory.has(cursor)) throw new Error('Incomplete container paging');
    cursorHistory.add(cursor);
    page = await entity.filter(scope, { sort: 'id', limit: PAGE_SIZE, cursor });
  }
  throw new Error('Container pagination limit reached');
}

export function formatLabelDate(value, locale = 'en-US') {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}(?:$|T)/.test(value)) return '';
  const isoDate = value.slice(0, 10);
  const day = new Date(isoDate + 'T00:00:00Z');
  if (!Number.isFinite(day.getTime()) || day.toISOString().slice(0, 10) !== isoDate) return '';
  if (value.length > 10 && !Number.isFinite(new Date(value).getTime())) return '';
  return new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'UTC' }).format(day);
}

export function formatLabelQuantity(value, locale = 'en-US') {
  if (!(typeof value === 'number' || (typeof value === 'string' && /^\d+(?:\.\d+)?$/.test(value.trim())))) return '';
  const grams = Number(value);
  if (!Number.isFinite(grams) || grams < 0) return '';
  return new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(grams) + ' g';
}

export function labelChoices(containers, genericName) {
  if (!containers.length) return [{ key: GENERIC_LABEL_KEY, name: genericName }];
  return containers.map(row => ({
    key: 'container:' + row.id,
    name: text(row.container_name) || genericName,
    container: row,
  }));
}

export function selectedLabelChoices(choices, selectedKeys) {
  if (selectedKeys === null) return choices;
  return choices.filter(choice => selectedKeys.includes(choice.key));
}

export function buildTobaccoLabels(blend, choices, options, { locale, labels }) {
  return choices.map(({ name, container }) => {
    const fields = [];
    const add = (label, value) => { if (value) fields.push({ label, value }); };
    if (options.manufacturer) add(labels.manufacturer, text(blend.manufacturer));
    if (options.quantity && container) add(labels.quantity, formatLabelQuantity(container.quantity_grams, locale));
    if (options.status && container && typeof container.is_open === 'boolean') {
      add(labels.status, container.is_open ? labels.open : labels.cellared);
    }
    if (options.added && container) add(labels.added, formatLabelDate(container.created_date, locale));
    if (options.blendDetails) {
      add(labels.batch, text(blend.batch_number));
      add(labels.production, formatLabelDate(blend.production_date, locale));
      add(labels.cellarStart, formatLabelDate(blend.cellar_start_date, locale));
    }
    return {
      title: text(blend.name) || labels.unnamedBlend,
      subtitle: container ? name : '',
      fields,
    };
  });
}

export function escapeLabelHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[char]));
}

/** The same inert, offline document is used for browser printing and download. */
export function createPrintableTobaccoLabelsHtml(labels, { title, lang = 'en' }) {
  const e = escapeLabelHtml;
  const safeLang = /^[A-Za-z]{2,8}(?:-[A-Za-z0-9]{1,8})*$/.test(lang) ? lang : 'en';
  return '<!doctype html><html lang="' + safeLang + '"><head><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; base-uri \'none\'; form-action \'none\'">' +
    '<title>' + e(title) + '</title><style>' +
    '@page{margin:12mm}*{box-sizing:border-box}body{margin:0;color:#111;background:#fff;font:12pt/1.35 system-ui,sans-serif}' +
    'article{display:inline-block;vertical-align:top;width:calc(50% - 3mm);min-height:45mm;margin:0 1.5mm 3mm;padding:3mm;' +
    'border:1px solid #555;border-radius:1mm;break-inside:avoid;page-break-inside:avoid;overflow-wrap:anywhere}' +
    'h1{font-size:14pt;line-height:1.2;margin:0 0 1.5mm;font-weight:700}h2{font-size:11pt;margin:0 0 1.5mm;font-weight:600}' +
    'p{margin:0.7mm 0;font-size:10pt}strong{font-weight:600}' +
    '@media screen{body{max-width:190mm;margin:8mm auto;padding:0 2mm}}@media screen and (max-width:520px){article{width:100%;margin:0 0 3mm}}' +
    '</style></head><body>' +
    labels.map(label => '<article dir="auto"><h1>' + e(label.title) + '</h1>' +
      (label.subtitle ? '<h2>' + e(label.subtitle) + '</h2>' : '') +
      label.fields.map(field => '<p><strong>' + e(field.label) + ':</strong> ' + e(field.value) + '</p>').join('') +
      '</article>').join('') + '</body></html>';
}

export function printTobaccoLabels(html, doc = document) {
  // Synchronous print of an isolated document: no popup, no page-wide print CSS,
  // no app chrome or unrelated inventory content. The HTML is escaped above.
  const frame = doc.createElement('iframe');
  frame.setAttribute('aria-hidden', 'true');
  frame.setAttribute('title', '');
  frame.setAttribute('tabindex', '-1');
  frame.setAttribute('sandbox', 'allow-same-origin allow-modals');
  frame.style.cssText = 'position:fixed;width:1px;height:1px;opacity:0;pointer-events:none;left:0;bottom:0;border:0';
  doc.body.appendChild(frame);
  let cleanupTimer;
  const cleanup = () => {
    if (cleanupTimer) clearTimeout(cleanupTimer);
    frame.remove();
  };
  try {
    const child = frame.contentDocument;
    const target = frame.contentWindow;
    if (!child || typeof target?.print !== 'function') throw new Error('Printing unavailable');
    child.open();
    child.write(html);
    child.close();
    target.addEventListener('afterprint', cleanup, { once: true });
    cleanupTimer = setTimeout(cleanup, 300000);
    target.focus();
    target.print();
  } catch (error) {
    cleanup();
    throw error;
  }
}

export function downloadTobaccoLabels(html, doc = document) {
  const url = URL.createObjectURL(new Blob([html], { type: 'text/html;charset=utf-8' }));
  const link = doc.createElement('a');
  link.href = url;
  link.download = 'collectionkeeper-labels.html';
  doc.body.appendChild(link);
  try { link.click(); } finally {
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }
}
