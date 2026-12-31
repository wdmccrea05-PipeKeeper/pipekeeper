import { describe,it,expect } from 'vitest';
import {catalogDesignations,pipeCatalogProfile,compareCatalogProfiles,catalogOverlap} from '../pipeCatalogProfile';
import {getVariantFromPipe} from '@/components/utils/pipeVariants';
import {buildCollectionClassificationReview} from '@/lib/curator/collectionClassificationReview';
import {analyzeSpecializations} from '@/lib/reports/specializationAnalysis';
describe('catalog profiles',()=>{
  const a={id:'a',name:'A',focus:['Burley','Burley-based','Virginia/Perique'],shape:'Billiard',sizeClass:'Large',bowl_material:'Briar',bowl_diameter_mm:24,bowl_depth_mm:45,bowl_width_mm:40,filter_type:'None',notes:'Original estate record'};
  const b={id:'b',name:'B',focus:['Burley-based','Virginia'],shape:'Dublin',sizeClass:'Small',bowl_material:'Morta',bowl_diameter_mm:17,bowl_depth_mm:31,filter_type:'9mm'};
  it('groups only equivalent catalog labels, not distinct families or custom labels',()=>{
    expect(catalogDesignations(a).map(d=>d.key)).toEqual(['burley','virginia/perique']);
    expect(catalogDesignations({focus:['Virginia','Virginia/Perique','Kentucky','Burley','Maltese Falcon']}).length).toBe(5);
  });
  it('uses actual dimensions and variant overrides, never external width as internal diameter',()=>{
    const profile=pipeCatalogProfile(a);
    expect(profile.dimensions).toBe('24 × 45 mm');
    expect(profile.wallEstimate).toBe(8);
    expect(profile.description).toContain('Filter: None');
    expect(profile.description).toContain('Original estate record');
    expect(pipeCatalogProfile({bowl_width_mm:40}).diameter).toBeNull();
    const resolved=getVariantFromPipe({...a,interchangeable_bowls:[{bowl_variant_id:'x',bowl_diameter_mm:16,bowl_depth_mm:29}]},'x');
    expect(pipeCatalogProfile(resolved).dimensions).toBe('16 × 29 mm');
  });
  it('recognizes distinct size, shape, material and measurement evidence despite the same family',()=>{
    const result=compareCatalogProfiles(a,b);
    expect(result.status).toBe('Physically differentiated');
    expect(result.differences.join(';')).toContain('Internal diameter: 24 vs 17 mm');
    expect(result.differences.join(';')).toContain('Filter: None vs 9mm');
    expect(catalogOverlap([a,b])[0].overlap).toEqual(['burley']);
  });
  it('does not infer redundancy, measurements or alternative labels without data',()=>{
    expect(compareCatalogProfiles({shape:'Billiard'},{shape:'Billiard'}).status).toBe('Insufficient comparable physical data');
    const result=buildCollectionClassificationReview({pipes:[a,b],blends:[{id:'v',blend_type:'Aromatic'}]},['pipekeeper'],{pipekeeper:true});
    expect(result.content).toContain('Physically differentiated');
    expect(result.content).toContain('Burley / Burley-based');
    expect(result.content).not.toContain('label-only what-if');
    expect(result.actions).toEqual([]);
  });
  it('includes same physical evidence in reports and preserves saved data',()=>{
    const before=JSON.stringify([a,b]);
    const ctx={items:[a,b].map(p=>({id:p.id,name:p.name,module:'pipe',category:p.shape,specialization:p.focus})),data:{pipes:[a,b]},sources:{},usage:[]};
    const result=analyzeSpecializations(ctx);
    const row=result.tables.find(t=>t.id==='pipe-detail').rows[0];
    expect(row.physical).toContain('24 × 45 mm');
    expect(row.aliases).toContain('Burley / Burley-based');
    expect(result.tables.find(t=>t.id==='physical-overlap').rows[0].status).toBe('Physically differentiated');
    expect(JSON.stringify([a,b])).toBe(before);
  });
});

describe('preference and blend evidence',()=>{
  it('keeps recorded user preferences and tobacco metadata separate from physical evidence',()=>{
    const context={userProfile:{preferred_shapes:['Dublin'],pipe_size_preference:'Small',preferred_blend_types:['Virginia']},pipes:[{id:'a',name:'A',shape:'Dublin',chamber_volume:'Small',focus:['Virginia']}],blends:[{id:'b',name:'B',blend_type:'Virginia',cut:'Flake',tobacco_components:['Virginia'],is_aromatic:false,condition:'Dry'}],smokingLogs:[{id:'l',pipe_id:'a',blend_id:'b',notes:'Recorded uneven burn; moisture noted'}]};
    const r=buildCollectionClassificationReview(context,['pipekeeper'],{pipekeeper:true});
    expect(r.content).toContain('Preferred shapes: Dublin');
    expect(r.content).toContain('Shape is among explicitly preferred shapes');
    expect(r.content).toContain('Cut: Flake');
    expect(r.content).toContain('Components: Virginia');
    expect(r.content).toContain('Recorded uneven burn; moisture noted');
    expect(r.actions).toEqual([]);
  });
});

describe('measurement integrity',()=>{
  it('retains raw values but withholds contradictory derived geometry',()=>{
    const suspect={shape:'Billiard',bowl_material:'Briar',bowl_diameter_mm:42,bowl_width_mm:42,bowl_depth_mm:45,bowl_height_mm:40};
    const p=pipeCatalogProfile(suspect);
    expect(p.diameter).toBeNull();expect(p.depth).toBeNull();
    expect(p.areaMm2).toBeNull();expect(p.cylindricalCapacityMl).toBeNull();
    expect(p.description).toContain('Internal diameter: 42 mm');
    expect(p.description).toContain('Measurement verification required');
    const diff=compareCatalogProfiles(suspect,{...suspect,bowl_diameter_mm:20,bowl_depth_mm:32});
    expect(diff.differences.join(';')).not.toMatch(/Internal diameter|Internal depth|Chamber opening area|Estimated cylindrical capacity/);
    expect(diff.missing.join(';')).toContain('verify recorded measurements');
    expect(diff.status).toBe('Insufficient comparable physical data');
  });
  it('does not treat inherited parent dimensions as verified measurements for a distinct bowl',()=>{
    const parent={id:'p',name:'Parent',bowl_diameter_mm:20,bowl_depth_mm:40,interchangeable_bowls:[{bowl_variant_id:'x',bowl_diameter_mm:18}]};
    const p=pipeCatalogProfile(getVariantFromPipe(parent,'x'));
    expect(p.diameter).toBe(18);expect(p.depth).toBeNull();
    expect(p.cylindricalCapacityMl).toBeNull();expect(p.description).toContain('Inherited internal dimensions');
  });
  it('flags conflicting external width aliases and invalid numerical inputs',()=>{
    const p=pipeCatalogProfile({bowl_diameter_mm:20,bowl_width_mm:42,bowl_outer_diameter_mm:35,bowl_depth_mm:-1});
    expect(p.measurementEvidence.issues).toHaveLength(2);
    expect(p.cylindricalCapacityMl).toBeNull();
  });
});

it('withholds direct Curator classification actions when linked evidence conflicts',()=>{
  const pipe={id:'a',name:'A',focus:['Virginia'],bowl_diameter_mm:40,bowl_width_mm:40};
  const blends=[{id:'b',blend_type:'English'},{id:'v',blend_type:'Virginia'}];
  const smokingLogs=Array.from({length:6},(_,i)=>({id:'l'+i,pipe_id:'a',blend_id:'b'}));
  const result=buildCollectionClassificationReview({pipes:[pipe],blends,smokingLogs},['pipekeeper'],{pipekeeper:true});
  expect(result.actions).toEqual([]);
  expect(result.content).toContain('verify contradictory pipe or linked blend evidence');
});
