import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/api/base44Client', () => ({ base44: {} }));
vi.mock('@/lib/integrationTelemetry', () => ({ trackedInvokeLLM: vi.fn() }));
vi.mock('@/lib/integrationErrorClassification', () => ({
  classifyIntegrationError: () => 'PROVIDER_ERROR',
  getUserFacingMessage: () => 'Search unavailable',
  normalizeQueryForTelemetry: (query) => query,
  INTEGRATION_ERROR_CATEGORIES: { VALID_ZERO_RESULTS: 'VALID_ZERO_RESULTS' },
}));

import { trackedInvokeLLM } from '@/lib/integrationTelemetry';
import { lookupCommercialReferenceName } from '@/components/identify/referenceLookup';
import { searchForRecord } from './unifiedSearchService';

const verified = {
  id: 'ref-1', kind: 'pipe', maker: 'Example', name: 'Model 320',
  variant_label: '', source_name: 'Factory specifications', source_url: 'https://example.com/reference',
  verified_at: '2026-12-30T00:00:00Z', specifications: {},
};
const jsonResponse = rows => ({ ok: true, json: async () => rows });

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn());
  trackedInvokeLLM.mockReset();
  trackedInvokeLLM.mockResolvedValue({ items: [{ name: 'Online result', maker: 'Example' }] });
});

afterEach(() => vi.unstubAllGlobals());

describe('typed Quick Add catalog lookup', () => {
  const examples = [
    ['pipe', 'maker', { shape: 'Egg', bowl_diameter_mm: 20.07, bowl_depth_mm: 46.23, length_mm: 166.37 }, 'bowl_depth_mm', 46.23],
    ['blend', 'manufacturer', { blend_type: 'Virginia', cut: 'Flake' }, 'cut', 'Flake'],
    ['bottle', 'distillery', { type: 'Single Malt', abv: 46 }, 'abv', 46],
    ['cigar', 'brand', { vitola: 'Robusto', length_inches: 5, ring_gauge: 50 }, 'ring_gauge', 50],
    ['wine', 'producer', { vintage: 2022, varietal: 'Merlot' }, 'vintage', 2022],
  ];

  it.each(examples)('maps a verified %s reference, keeping source evidence and skipping AI', async (kind, brandField, specs, field, expected) => {
    fetch.mockResolvedValueOnce(jsonResponse([{ ...verified, kind, specifications: { ...specs, purchase_price: 25, condition: 'Mint', mystery: 'unverified' } }]));
    const response = await searchForRecord('Example Model 320', kind);
    expect(response.referenceSource).toBe(true);
    expect(response.noResults).toBe(false);
    expect(response.results).toHaveLength(1);
    expect(response.results[0]).toMatchObject({
      entityType: kind, title: verified.name, matchedBrand: verified.maker,
      sourceDomain: 'example.com', url: verified.source_url,
      reference: { id: verified.id, sourceName: verified.source_name, verifiedAt: verified.verified_at },
      metadata: { [brandField]: verified.maker, [field]: expected },
    });
    expect(response.results[0].metadata.description).toContain('verified 2026-12-30');
    expect(response.results[0].metadata.description).toContain(verified.source_url);
    expect(response.results[0].metadata).not.toHaveProperty('purchase_price');
    expect(response.results[0].metadata).not.toHaveProperty('condition');
    expect(response.results[0].metadata).not.toHaveProperty('mystery');
    expect(response.results[0].metadata).not.toHaveProperty('barcode');
    expect(trackedInvokeLLM).not.toHaveBeenCalled();
    expect(fetch).toHaveBeenCalledTimes(1);
    const [url, request] = fetch.mock.calls[0];
    expect(url).toContain('/rest/v1/rpc/lookup_catalog_name');
    expect(request.credentials).toBe('omit');
    expect(request.headers).not.toHaveProperty('Authorization');
    expect(JSON.parse(request.body)).toEqual({ p_query: 'Example Model 320', p_kind: kind, p_limit: 10 });
  });

  it('keeps exact factory terminology in evidence and only maps schema-supported classifications', async () => {
    fetch.mockResolvedValueOnce(jsonResponse([{
      ...verified, maker: 'Savinelli', name: 'Siena 320 KS',
      specifications: {
        stem_material: 'Methacrylate', bend: 'Half Bent', size_class: 'King Size',
        bowl_material: 'Briar', shape: 'Author', finish: 'Smooth', bowl_diameter_mm: 23.6,
      },
    }]));
    const response = await searchForRecord('Savinelli Siena 320 KS', 'pipe');
    const raw = response.results[0].metadata;
    expect(raw).toMatchObject({ bend: '1/2 Bent', bowl_material: 'Briar', shape: 'Author', finish: 'Smooth', bowl_diameter_mm: 23.6 });
    expect(raw).not.toHaveProperty('stem_material');
    expect(raw).not.toHaveProperty('size_class');
    expect(raw.description).toContain('Methacrylate');
    expect(raw.description).toContain('King Size');
    expect(trackedInvokeLLM).not.toHaveBeenCalled();
  });

  it('preserves documented blend component arrays as exact catalog facts', async () => {
    fetch.mockResolvedValueOnce(jsonResponse([{
      ...verified, kind: 'blend', specifications: { components: ['Virginia', 'Perique'], blend_type: 'Unknown manufacturer category' },
    }]));
    const result = await searchForRecord('Example Model 320', 'blend');
    expect(result.results[0].metadata.tobacco_components).toEqual(['Virginia', 'Perique']);
    expect(result.results[0].metadata.description).toContain('Published components: Virginia, Perique.');
    expect(result.results[0].metadata.description).toContain('Unknown manufacturer category');
    expect(result.results[0].metadata).not.toHaveProperty('blend_type');
  });

  it('preserves ambiguous variants and downgrades confidence, even at a limit of one', async () => {
    fetch.mockResolvedValueOnce(jsonResponse([
      { ...verified, id: 'ks', variant_label: 'KS', specifications: { bowl_depth_mm: 37 } },
      { ...verified, id: 'ex', variant_label: 'EX', specifications: { bowl_depth_mm: 50 } },
    ]));
    const response = await searchForRecord('Example Model 320', 'pipe', { maxResults: 1 });
    expect(response.results).toHaveLength(2);
    expect(response.results.map(result => result.subtitle)).toEqual(['Example · KS', 'Example · EX']);
    expect(response.results.every(result => !result.isExactMatch && result.confidenceLabel === 'Medium')).toBe(true);
    expect(response.results.map(result => result.metadata.bowl_depth_mm)).toEqual([37, 50]);
    expect(JSON.parse(fetch.mock.calls[0][1].body).p_limit).toBe(2);
    expect(trackedInvokeLLM).not.toHaveBeenCalled();
  });

  it('never treats a unique prefix or missing variant as an exact match', async () => {
    fetch.mockResolvedValueOnce(jsonResponse([{ ...verified, variant_label: 'EX' }]));
    const response = await searchForRecord('Example Model', 'pipe');
    expect(response.results[0].isExactMatch).toBe(false);
    expect(response.results[0].confidenceLabel).toBe('Medium');
    expect(trackedInvokeLLM).not.toHaveBeenCalled();
  });

  it.each([
    ['miss', jsonResponse([])],
    ['server error', { ok: false }],
    ['wrong module', jsonResponse([{ ...verified, kind: 'wine' }])],
    ['unverified source', jsonResponse([{ ...verified, verified_at: '' }])],
    ['unsafe source', jsonResponse([{ ...verified, source_url: 'https://user:pass@example.com' }])],
    ['duplicate IDs', jsonResponse([verified, verified])],
    ['malformed data', jsonResponse({ rows: [] })],
  ])('uses the existing AI fallback once on %s', async (_, response) => {
    fetch.mockResolvedValueOnce(response);
    const result = await searchForRecord('Example Model 320', 'pipe');
    expect(result.referenceSource).toBeUndefined();
    expect(result.results[0].title).toBe('Online result');
    expect(trackedInvokeLLM).toHaveBeenCalledTimes(1);
  });

  it('uses fallback once if fetch is rejected', async () => {
    fetch.mockRejectedValueOnce(new Error('Offline'));
    const result = await searchForRecord('Example Model 320', 'pipe');
    expect(result.results[0].title).toBe('Online result');
    expect(trackedInvokeLLM).toHaveBeenCalledTimes(1);
  });

  it('allows the user to explicitly search more widely after a partial reference hit', async () => {
    const result = await searchForRecord('Example Model 320', 'pipe', { skipReference: true });
    expect(result.results[0].title).toBe('Online result');
    expect(fetch).not.toHaveBeenCalled();
    expect(trackedInvokeLLM).toHaveBeenCalledTimes(1);
  });

  it('does not transmit obviously non-product or invalid queries to the reference service', async () => {
    expect(await lookupCommercialReferenceName('account@example.com', 'pipe')).toBeNull();
    expect(await lookupCommercialReferenceName('https://example.com/a', 'pipe')).toBeNull();
    expect(await lookupCommercialReferenceName('Example Model 320', 'unknown')).toBeNull();
    expect(await lookupCommercialReferenceName('Example\nModel 320', 'pipe')).toBeNull();
    expect(await lookupCommercialReferenceName('x'.repeat(161), 'pipe')).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
  });
});
