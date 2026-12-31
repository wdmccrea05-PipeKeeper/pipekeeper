import { readFileSync } from 'node:fs';
import {describe, expect, it, vi} from 'vitest';
import {
  approvedCorrectionRows, compareReference, canReviewOwnedRecord, initialReferenceQuery,
  referenceIdentity, verifyReferenceReviewFresh,
} from './referenceComparison';

const date = '2026-12-31T12:00:00Z';
const owner = 'collector@example.com';
const match = (id, raw, variant = '') => ({
  raw,
  reference: { id, variant, sourceName: 'Documented manufacturer', sourceUrl: 'https://manufacturer.example/specs', verifiedAt: date },
});
const blend = { id: 'b-1', created_by: owner, updated_date: date, name: 'Haunted Bookshop', manufacturer: 'Cornell & Diehl',
  blend_type: 'Virginia', notes: 'Personal notes', purchase_price: 22, tin_total_tins: 3 };
const haunted = match('haunted', { name: 'Haunted Bookshop', manufacturer: 'Cornell & Diehl', blend_type: 'Burley',
  tobacco_components: ['Burley', 'Virginia', 'Perique'], cut: 'Ribbon', purchase_price: 99, notes: 'Not for the record' });

describe('verified reference comparison', () => {
  it('shows a documented manufacturer classification correction, not a change to the owned record or personal details', () => {
    const reviewed = compareReference('blend', blend, haunted, [haunted]);
    expect(reviewed.identity).toBe('exact');
    expect(reviewed.rows.find(r => r.key === 'blend_type')).toMatchObject({
      current: 'Virginia', documented: 'Burley', status: 'different', eligible: true,
    });
    expect(reviewed.rows.find(r => r.key === 'cut')).toMatchObject({ current: undefined, documented: 'Ribbon', status: 'missing', eligible: true });
    expect(reviewed.rows.find(r => r.key === 'strength')).toMatchObject({ status: 'unknownReference', eligible: false });
    expect(reviewed.rows.map(r => r.key)).not.toEqual(expect.arrayContaining(['purchase_price', 'notes', 'tin_total_tins']));
    expect(approvedCorrectionRows(reviewed, ['blend_type', 'cut'], false)).toEqual([]);
    expect(approvedCorrectionRows(reviewed, ['blend_type', 'purchase_price', 'notes'], true).map(r => r.key)).toEqual(['blend_type']);
    expect(blend).toMatchObject({ blend_type: 'Virginia', purchase_price: 22, notes: 'Personal notes', tin_total_tins: 3 });
  });
  it('preserves published terminology and component arrays without treating unsupported taxonomy as a selectable correction', () => {
    const pirate = { ...blend, name: 'Pirate Kake', cut: 'Crumble Cake' };
    const source = match('pirate', { name: 'Pirate Kake', manufacturer: 'Cornell & Diehl', tobacco_components: ['Latakia', 'Burley', 'Oriental'] });
    source.documented = { cut: 'Cake', tobacco_components: ['Latakia', 'Burley', 'Oriental'] };
    const reviewed = compareReference('blend', pirate, source, [source]);
    expect(reviewed.rows.find(r => r.key === 'cut')).toMatchObject({ documented: 'Cake', unsupported: true, eligible: false });
    expect(reviewed.rows.find(r => r.key === 'tobacco_components')).toMatchObject({
      documented: ['Latakia', 'Burley', 'Oriental'], eligible: true,
    });
    const pipe = { maker: 'Maker', name: 'Model', bend: 'Straight' };
    const sourcePipe = match('pipe', { maker: 'Maker', name: 'Model', bend: '1/2 Bent' });
    sourcePipe.documented = { bend: 'Half bent' };
    const bend = compareReference('pipe', pipe, sourcePipe, [sourcePipe]).rows.find(r => r.key === 'bend');
    expect(bend).toMatchObject({ documented: 'Half bent', proposed: '1/2 Bent', mapped: true, eligible: true });
  });
  it('prevents the Oliva Maduro variant from being treated as the non-Maduro variant', () => {
    const cigar = { brand: 'Oliva', name: 'Serie V Melanio Maduro Robusto', line: 'Serie V Melanio Maduro', vitola: 'Robusto' };
    const nonMaduro = match('regular', { brand: 'Oliva', name: 'Serie V Melanio Robusto', line: 'Serie V Melanio', vitola: 'Robusto', wrapper: 'Ecuador' });
    const maduro = match('maduro', { brand: 'Oliva', name: 'Serie V Melanio Maduro Robusto', line: 'Serie V Melanio Maduro', vitola: 'Robusto', wrapper: 'Mexico' });
    const wrong = compareReference('cigar', cigar, nonMaduro, [nonMaduro, maduro]);
    expect(wrong.identity).toBe('mismatch');
    expect(approvedCorrectionRows(wrong, ['wrapper'], true)).toEqual([]);
    expect(referenceIdentity('cigar', cigar, maduro, [nonMaduro, maduro])).toBe('exact');
  });
  it('compares model pipe measurements without offering to replace actual measurements; rejects another shape code', () => {
    const pipe = { maker: 'Savinelli', name: 'Savinelli Siena 320 KS', shapeNumber: '320KS', bowl_diameter_mm: 20.1 };
    const ks = match('ks', { maker: 'Savinelli', name: 'Siena 320 KS', shape_number: '320 KS', bowl_diameter_mm: 21, shape: 'Author' }, '320 KS');
    const ex = match('ex', { maker: 'Savinelli', name: 'Siena 320 EX', shape_number: '320 EX', bowl_diameter_mm: 23 }, '320 EX');
    const reviewed = compareReference('pipe', pipe, ks, [ks, ex]);
    expect(reviewed.identity).toBe('exact');
    expect(reviewed.rows.find(r => r.key === 'bowl_diameter_mm')).toMatchObject({ current: 20.1, documented: 21, status: 'different', eligible: false });
    expect(approvedCorrectionRows(reviewed, ['bowl_diameter_mm', 'shape'], true).map(r => r.key)).toEqual(['shape']);
    expect(referenceIdentity('pipe', pipe, ex, [ks, ex])).toBe('mismatch');
  });
  it('rejects an inconsistent vintage or another bottle size even if names match', () => {
    const ridge = match('ridge-22', { producer: 'Ridge Vineyards', name: 'Lytton Springs 2022', vintage: 2022 });
    const wine = { producer: 'Ridge Vineyards', name: 'Lytton Springs', vintage: 2022 };
    expect(referenceIdentity('wine', wine, ridge, [ridge])).toBe('exact');
    expect(referenceIdentity('wine', { ...wine, vintage: 2023 }, ridge, [ridge])).toBe('mismatch');
    const whiskey = match('46', { distillery: "Maker's Mark", name: '46 French Oaked Bourbon', bottle_size: '750ml', age: 5 });
    const bottle = { distillery: "Maker's Mark", name: '46 French Oaked Bourbon', bottle_size: '1L' };
    expect(referenceIdentity('bottle', bottle, whiskey, [whiskey])).toBe('mismatch');
    expect(referenceIdentity('bottle', { ...bottle, bottle_size: '0.75 L' }, whiskey, [whiskey])).toBe('exact');
  });
  it('does not allow selecting corrections where more than one edition remains unresolved', () => {
    const a = match('a', { distillery: 'Maker', name: 'Expression', edition: '2024', type: 'Bourbon' }, '2024');
    const b = match('b', { distillery: 'Maker', name: 'Expression', edition: '2025', type: 'Bourbon' }, '2025');
    const record = { distillery: 'Maker', name: 'Expression' };
    expect(referenceIdentity('bottle', record, a, [a, b])).toBe('ambiguous');
    expect(approvedCorrectionRows(compareReference('bottle', record, a, [a, b]), ['type'], true)).toEqual([]);
    expect(referenceIdentity('bottle', { ...record, edition: '2024' }, a, [a, b])).toBe('exact');
    expect(referenceIdentity('bottle', record, a, [a])).toBe('confirmVariant');
  });
  it('only suggests an editable public product query, never notes or ownership details', () => {
    expect(initialReferenceQuery('blend', blend)).toBe('Cornell & Diehl Haunted Bookshop');
    expect(canReviewOwnedRecord(blend, owner)).toBe(true);
    expect(canReviewOwnedRecord(blend, 'different@example.com')).toBe(false);
  });
  it('rejects a conflicting platform owner ID even when the email agrees', async () => {
    const record = { ...blend, created_by_id: 'owner-id' };
    expect(canReviewOwnedRecord(record, owner, 'owner-id')).toBe(true);
    expect(canReviewOwnedRecord(record, owner, 'other-id')).toBe(false);
    const filter = vi.fn().mockResolvedValue([{ ...record, created_by_id: 'other-id' }]);
    const api = { auth: { me: vi.fn().mockResolvedValue({email: owner, id: 'owner-id'}) }, entities: { TobaccoBlend: {filter} } };
    const request = { kind: 'blend', record, email: owner, userId: 'owner-id' };
    expect(await verifyReferenceReviewFresh(api, request)).toBe(false);
    filter.mockResolvedValue([record]);
    expect(await verifyReferenceReviewFresh(api, request)).toBe(true);
    api.auth.me.mockResolvedValue({email: owner, id: 'other-id'});
    expect(await verifyReferenceReviewFresh(api, request)).toBe(false);
  });
  it('requires a fresh authenticated owner-scoped record and fails closed when stale or malformed', async () => {
    const filter = vi.fn().mockResolvedValue([blend]);
    const update = vi.fn();
    const api = { auth: { me: vi.fn().mockResolvedValue({ email: owner }) }, entities: { TobaccoBlend: { filter, update } } };
    const request = { kind: 'blend', record: blend, email: owner };
    expect(await verifyReferenceReviewFresh(api, request)).toBe(true);
    expect(filter).toHaveBeenLastCalledWith({ id: blend.id, created_by: owner }, '-updated_date', 2);
    filter.mockResolvedValue([{ ...blend, blend_type: 'Burley' }]);
    expect(await verifyReferenceReviewFresh(api, request)).toBe(false);
    filter.mockResolvedValue([{ ...blend, updated_date: '2027-01-01' }]);
    expect(await verifyReferenceReviewFresh(api, request)).toBe(false);
    filter.mockResolvedValue([{ ...blend, created_by: 'other@example.com' }]);
    expect(await verifyReferenceReviewFresh(api, request)).toBe(false);
    filter.mockResolvedValue([blend, blend]);
    expect(await verifyReferenceReviewFresh(api, request)).toBe(false);
    api.auth.me.mockResolvedValue({ email: 'other@example.com' });
    expect(await verifyReferenceReviewFresh(api, request)).toBe(false);
    expect(update).not.toHaveBeenCalled();
  });
});

it('all detail comparison entry points use authenticated account rather than merged profile ID', () => {
  for (const page of ['Pipe','Tobacco','Bottle','Cigar','Wine']) {
    const source = readFileSync('src/pages/' + page + 'Detail.jsx', 'utf8');
    expect(source).toContain('email={authAccount?.email} userId={authAccount?.id}');
    expect(source).not.toContain('email={user?.email} userId={user?.id}');
  }
});
