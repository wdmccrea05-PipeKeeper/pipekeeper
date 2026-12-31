import { afterEach, describe, expect, it, vi } from 'vitest';
import { lookupCommercialReference, normalizeGTIN } from '../referenceLookup';
vi.mock('@/lib/integrationTelemetry', () => ({trackedInvokeLLM: vi.fn()}));
import { trackedInvokeLLM } from '@/lib/integrationTelemetry';
import { identifyByUPC } from '../upcLookup';

const options = fetchImpl => ({fetchImpl,url:'https://catalog.example.invalid',key:'publishable-test'});
const fixture = (kind='pipe', id='fixture', specs={}) => ({id,kind,maker:'Fixture Maker',name:'Fixture Model',variant_label:'Variant A',specifications:specs,source_name:'Fixture source',source_url:'https://example.invalid/reference',verified_at:'2026-12-31T10:00:00Z'});
const reply = data => vi.fn().mockResolvedValue({ok:true,json:async()=>data});
afterEach(()=>{vi.unstubAllGlobals();vi.clearAllMocks();});

describe('verified reference barcode lookup',()=>{
  it('normalizes valid GTIN with leading zeroes and rejects invalid values',()=>{
    expect(normalizeGTIN('012345678905')).toBe('00012345678905');
    expect(normalizeGTIN('96385074')).toBe('00000096385074');
    expect(normalizeGTIN('012345678904')).toBeNull();
    expect(normalizeGTIN('000000000000')).toBeNull();
    expect(normalizeGTIN('12 345678905')).toBeNull();
  });
  it('uses only a bounded exact barcode/module request and preserves documented identity', async()=>{
    const fetch=reply([fixture('pipe','a',{bowl_diameter_mm:21,bowl_depth_mm:43,shape:'Billiard',condition:'Mint',purchase_price:100})]);
    const result=await lookupCommercialReference('012345678905','pipe',options(fetch));
    expect(result).toMatchObject({confidence:'high',selected:null,referenceSource:true});
    expect(result.candidates[0]).toMatchObject({name:'Fixture Model',maker:'Fixture Maker',source:'reference',valuationSeed:{},details:{bowl_diameter_mm:21,bowl_depth_mm:43,condition:'',barcode:'012345678905'}});
    expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({p_gtin:'00012345678905',p_kind:'pipe'});
  });
  it('leaves shared-code variants unselected',async()=>{
    const result=await lookupCommercialReference('012345678905','wine',options(reply([fixture('wine','1',{vintage:2019}),fixture('wine','2',{vintage:2020})])));
    expect(result.confidence).toBe('medium');expect(result.selected).toBeNull();expect(result.candidates).toHaveLength(2);
    expect(result.candidates.map(c=>c.details.vintage)).toEqual([2019,2020]);
  });
  it('does not infer a vintage or bottle size or accept purchase price',async()=>{
    const result=await lookupCommercialReference('012345678905','bottle',options(reply([fixture('bottle','x',{purchase_price:999})])));
    expect(result.candidates[0].details.bottle_size).toBe('');
    expect(result.candidates[0].valuationSeed).toEqual({});
    const wine=await lookupCommercialReference('012345678905','wine',options(reply([fixture('wine')])));
    expect(wine.confidence).toBe('medium');expect(wine.candidates[0].details.vintage).toBeNull();
  });
  it('fails closed on wrong kind, invalid provenance, duplicate rows, or network failure',async()=>{
    expect(await lookupCommercialReference('012345678905','pipe',options(reply([fixture('wine')])))).toBeNull();
    expect(await lookupCommercialReference('012345678905','pipe',options(reply([{...fixture(),verified_at:null}])))).toBeNull();
    expect(await lookupCommercialReference('012345678905','pipe',options(reply([fixture(),fixture()])))).toBeNull();
    expect(await lookupCommercialReference('012345678905','pipe',options(vi.fn().mockRejectedValue(Error('offline'))))).toBeNull();
  });
  it('skips web/LLM lookup when a verified match exists',async()=>{
    vi.stubGlobal('fetch',reply([fixture('cigar')]));
    const result=await identifyByUPC('012345678905','cigar');
    expect(result.referenceSource).toBe(true);expect(trackedInvokeLLM).not.toHaveBeenCalled();
  });
  it('preserves existing lookup for catalog miss and invalid barcode',async()=>{
    vi.stubGlobal('fetch', reply([]));
    trackedInvokeLLM.mockResolvedValue({name:'Existing fallback',confidence:'high'});
    const a=await identifyByUPC('012345678905','blend');
    expect(a.candidates[0].name).toBe('Existing fallback');expect(trackedInvokeLLM).toHaveBeenCalledTimes(1);
    await identifyByUPC('invalid','blend');expect(trackedInvokeLLM).toHaveBeenCalledTimes(2);
  });
});
