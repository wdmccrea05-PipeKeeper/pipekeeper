// Owner-scoped, complete reads for physical storage. Admin role never broadens
// this collector workflow. Positional paging stops only on an empty page.
const PAGE_SIZE = 200;
const MAX_PAGES = 200;
const EMAIL = value => String(value || '').trim().toLowerCase();
export const HUMIDOR_POSITION_FIELDS = ['humidor_tray', 'humidor_shelf', 'humidor_drawer', 'humidor_section'];
const clean = value => typeof value === 'string' && value.trim() ? value.trim() : null;

export function isOwnedStorageRecord(row, user, ownerMode = 'record') {
  if (!row?.id || !user?.email) return false;
  if (ownerMode === 'email') return !!row.created_by && EMAIL(row.created_by) === EMAIL(user.email);
  // Platform-ID ownership is authoritative for Cigar/Wine and histories.
  // Only an ID-less legacy row can fall back to email, never a conflicting ID.
  if (row.created_by_id) return !!user.id && row.created_by_id === user.id;
  if (ownerMode === 'id') return false;
  return !!row.created_by && EMAIL(row.created_by) === EMAIL(user.email);
}

export async function readOwnedStorageRecords(entity, user, { where = {}, sort = 'id', ownerMode = 'record' } = {}) {
  if (!user?.email || (ownerMode !== 'email' && !user?.id)) throw new Error('Missing storage owner');
  const filters = ownerMode === 'email' ? [{ created_by: user.email }]
    : ownerMode === 'id' ? [{ created_by_id: user.id }]
      : [{ created_by_id: user.id }, { created_by: user.email }];
  const all = new Map();
  for (const filter of filters) {
    let skip = 0;
    const seen = new Set();
    let complete = false;
    for (let pageIndex = 0; pageIndex < MAX_PAGES; pageIndex += 1) {
      const page = await entity.filter({ ...where, ...filter }, sort, PAGE_SIZE, skip);
      if (!Array.isArray(page)) throw new Error('Malformed storage response');
      if (!page.length) { complete = true; break; }
      for (const row of page) {
        if (!row?.id || seen.has(row.id)) throw new Error('Storage paging repeated or missing record');
        seen.add(row.id);
        // The email legacy query can also find rows with a conflicting platform
        // owner. Exclude them; never display or mutate other collectors' rows.
        if (!isOwnedStorageRecord(row, user, ownerMode)) {
          if (ownerMode === 'record' && filter.created_by && EMAIL(row.created_by) === EMAIL(user.email) && row.created_by_id) continue;
          throw new Error('Storage query returned an out-of-scope record');
        }
        // Guard exact reference filters used for ownership checks and occupancy.
        for (const [key, value] of Object.entries(where)) {
          if (typeof value === 'string' && row[key] !== value) throw new Error('Storage query returned an out-of-scope record');
          if (Array.isArray(value?.$in) && !value.$in.includes(row[key])) throw new Error('Storage query returned an out-of-scope record');
        }
        all.set(row.id, row);
      }
      skip += page.length;
    }
    if (!complete) throw new Error('Storage paging limit reached');
  }
  return [...all.values()];
}

export async function requireOwnedStorageRecord(entity, user, id, ownerMode = 'record') {
  if (!id) throw new Error('Missing storage record id');
  const rows = await readOwnedStorageRecords(entity, user, { where: { id }, ownerMode });
  if (rows.length !== 1) throw new Error('Storage record no longer exists or is not owned');
  return rows[0];
}

export function buildHumidorAssignmentPatch(current, target) {
  const id = clean(target);
  const patch = { humidor_id: id };
  if (!id || clean(current?.humidor_id) !== id) {
    for (const field of HUMIDOR_POSITION_FIELDS) patch[field] = null;
  }
  return patch;
}

export function changeHumidorForm(form, target) {
  const id = target === 'none' ? '' : clean(target) || '';
  if ((form.humidor_id || '') === id && id) return form;
  return { ...form, humidor_id: id, ...Object.fromEntries(HUMIDOR_POSITION_FIELDS.map(field => [field, ''])) };
}

export function buildHumidorFormPatch(form, original = {}) {
  const id = clean(form.humidor_id);
  const next = { humidor_id: id };
  for (const field of HUMIDOR_POSITION_FIELDS) next[field] = id ? clean(form[field]) : null;
  // No user edit means no write; do not overwrite a concurrent storage change.
  const dirty = Object.keys(next).some(field => next[field] !== clean(original[field]));
  return dirty ? next : {};
}

export async function deleteEmptyOwnedHumidor(entities, user, id) {
  await requireOwnedStorageRecord(entities.HumidorLocation, user, id, 'email');
  const assigned = await readOwnedStorageRecords(entities.Cigar, user, { where: { humidor_id: id } });
  // Do not destructively detach records in a multi-write client operation.
  // Even archived/zero-stock records retain their historical location.
  if (assigned.length) return { deleted: false, assigned: assigned.length };
  await entities.HumidorLocation.delete(id);
  return { deleted: true, assigned: 0 };
}
