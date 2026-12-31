import { describe, expect, it, vi } from 'vitest';

vi.mock('@/api/base44Client', () => ({ base44: {} }));
vi.mock('@/components/hooks/useCurrentUser', () => ({ useCurrentUser: vi.fn() }));
vi.mock('@/components/ui/button', () => ({ Button: () => null }));
vi.mock('sonner', () => ({ toast: {} }));
import { buildRecord } from './AddFlowQuickConfirm';

const reference = { id: 'verified-ref', sourceName: 'Factory specs', verifiedAt: '2026-12-30T00:00:00Z' };
const description = 'Verified reference: Factory specs (2026-12-30).';

describe('verified reference confirmation data', () => {
  it('retains positive, numeric pipe measurements and schema-supported design facts with source notes', () => {
    const pipe = buildRecord('pipe', {
      _reference: reference, name: 'Model', maker: 'Maker', description, shape: 'Egg',
      length_mm: 166.37, weight_grams: 56.7, bowl_depth_mm: 46.23, bowl_diameter_mm: 20.07,
      bowl_height_mm: 55.63, bowl_width_mm: 38.1, bowl_style: 'Oval / Egg',
      bend: '1/4 Bent', size_class: 'Standard', shank_shape: 'Round',
    });
    expect(pipe).toMatchObject({
      length_mm: 166.37, weight_grams: 56.7, bowl_depth_mm: 46.23, bowl_diameter_mm: 20.07,
      bowl_height_mm: 55.63, bowl_width_mm: 38.1, bowlStyle: 'Oval / Egg',
      bend: '1/4 Bent', sizeClass: 'Standard', shankShape: 'Round', notes: description,
    });
    expect(pipe.purchase_price).toBeUndefined();
    expect(pipe.condition).toBeUndefined();
  });

  it('retains verified tobacco components and rejects malformed arrays', () => {
    expect(buildRecord('blend', { _reference: reference, name: 'Blend', tobacco_components: ['Virginia', 'Perique'] }).tobacco_components).toEqual(['Virginia', 'Perique']);
    expect(buildRecord('blend', { _reference: reference, name: 'Blend', tobacco_components: ['Virginia', { name: 'Perique' }] }).tobacco_components).toBeUndefined();
    expect(buildRecord('blend', { name: 'Blend', tobacco_components: ['Virginia'] })).not.toHaveProperty('tobacco_components');
  });

  it('retains documented cigar dimensions and bottle editions', () => {
    expect(buildRecord('cigar', { _reference: reference, name: 'Model', description, length_inches: 5, ring_gauge: 50, factory: 'Factory' })).toMatchObject({
      length_inches: 5, ring_gauge: 50, factory: 'Factory', personal_notes: description,
    });
    expect(buildRecord('bottle', { _reference: reference, name: 'Bottle', description, edition: '2025 edition' })).toMatchObject({
      edition: '2025 edition', notes: description,
    });
  });

  it('does not persist invalid dimensions, unsupported classification, or unverified new facts', () => {
    const pipe = buildRecord('pipe', { _reference: reference, name: 'Model', length_mm: -1, weight_grams: '123', bowl_depth_mm: Infinity, bowl_style: 'Unsupported' });
    expect(pipe.length_mm).toBeUndefined();
    expect(pipe.weight_grams).toBeUndefined();
    expect(pipe.bowl_depth_mm).toBeUndefined();
    expect(pipe.bowlStyle).toBeUndefined();
    expect(buildRecord('pipe', { name: 'Model', length_mm: 100 })).not.toHaveProperty('length_mm');
  });
});
