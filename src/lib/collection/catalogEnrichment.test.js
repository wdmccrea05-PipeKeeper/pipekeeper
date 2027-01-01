import {describe,it,expect,vi} from 'vitest';
import {CATALOG_KINDS,buildCatalogProposal,scanCatalog,commitCatalogProposal,
  loadCatalogCheck,saveCatalogCheck,catalogCheckDue,CHECK_INTERVAL} from './catalogEnrichment';
import {inferBlendFamily,inferAromaticFromFields} from '@/components/utils/pairingScoreCanonical';
import {pipeEditionEvidence} from '@/lib/valuation/pipeEditionEvidence';
import {lookupCommercialReferenceName} from '@/components/identify/referenceLookup';
const user={id:'owner',email:'owner@example.com'};
const date='2026-12-31T12:00:00Z';
const record=(props={})=>({id:'b',created_by:user.email,created_by_id:user.id,updated_date:date,name:'Haunted Bookshop',manufacturer:'Cornell & Diehl',cut:'Ribbon',blend_type:'Virginia',notes:'Private',rating:5,production_status:'Open',...props});
const match=(raw={},variant='Ribbon',id='ref')=>({raw:{name:'Haunted Bookshop',manufacturer:'Cornell & Diehl',cut:'Ribbon',blend_type:'Burley',tobacco_components:['Burley','Perique','Virginia'],rating:1,...raw},reference:{id,variant,verifiedAt:date,sourceName:'Manufacturer',sourceUrl:'https://example.com/spec'}});
function fakeApi(data={}){
  const rows=Object.fromEntries(Object.values(CATALOG_KINDS).map(({entity})=>[entity,[...(data[entity]||[])]]));
  const api={auth:{me:vi.fn(async()=>user)},entities:{}};
  for(const [entity,items] of Object.entries(rows)){
    api.entities[entity]={
      filter:vi.fn(async (q,sort,limit,skip)=>items.filter(r=>Object.entries(q).every(([k,v])=>r[k]===v)).slice(skip,skip+limit)),
      updateMany:vi.fn(async(q,ops)=>{const i=items.findIndex(r=>Object.entries(q).every(([k,v])=>v?.$in?v.$in.includes(r[k]??null):r[k]===v));if(i<0)return {success:true,updated:0,has_more:false};items[i]={...items[i],...ops.$set,updated_date:'new'};return {success:true,updated:1,has_more:false};})
    };
  }
  api.entities.CollectionActivity={create:vi.fn(async()=>({id:'history'}))};
  return {api,rows};
}
const getProposal=(r=record(),m=match())=>buildCatalogProposal('blend',r,[m]).proposal;
describe('catalog-first enrichment',()=>{
  it('uses the exact documented blend identity, with cut corroboration and no rating or notes',()=>{
    const p=getProposal();
    expect(p.identity).toBe('exact');
    expect(p.rows.map(r=>r.key)).toEqual(['blend_type','tobacco_components']);
  });
  it('uses the documented Burley category rather than reclassifying incidental Virginia and Perique ingredients',()=>{
    const blend={...record(),blend_type:'Burley',blend_family:'vaper',tobacco_components:['Burley','Virginia','Perique']};
    expect(inferBlendFamily(blend,inferAromaticFromFields(blend),blend.tobacco_components)).toBe('burley');
  });
  it('allows edition size with approval and does not change individual dimensions or assign a shape',async()=>{
    const pipe=record({id:'p',name:'Pipe of the Year 2026 — Canada in Space',maker:'Brigham',finish:'Sandblast',bowl_diameter_mm:20.07,shape:'Egg',edition_size:null});
    const ref=match({name:pipe.name,maker:'Brigham',production_count:125,release_year:2026,bowl_diameter_mm:20.1,finish:'Sandblast'},'2026 numbered edition, 125 pieces');
    const p=buildCatalogProposal('pipe',pipe,[ref]).proposal;
    expect(p.rows.map(r=>r.key)).toEqual(['production_count']);
    expect(p.identity).toBe('confirmVariant');
    const {api}=fakeApi({Pipe:[pipe]});
    const result=await commitCatalogProposal(api,user,p,{keys:['production_count'],confirmed:true,lookupFn:async()=>[ref]});
    expect(api.entities.Pipe.updateMany).toHaveBeenCalledWith({id:'p',updated_date:date,created_by_id:user.id},{$set:{edition_size:125}});
    expect(pipeEditionEvidence(result.updated)).toMatchObject({count:125,limited:true,difficulty:'hard'});
  });
  it('requires individual confirmation for an unresolved cut',()=>{
    expect(getProposal(record({cut:''})).identity).toBe('confirmVariant');
  });
  it('blocks ambiguous candidates, truncated responses and wrong name',()=>{
    expect(buildCatalogProposal('blend',record(),[match(),match({},'Ribbon','2')]).status).toBe('ambiguous');
    expect(buildCatalogProposal('blend',record(),Array.from({length:10},(_,i)=>match({},'Ribbon',String(i)))).status).toBe('ambiguous');
    expect(buildCatalogProposal('blend',record(),[match({name:'Different'})]).status).toBe('identityMismatch');
  });
  it('retains measurements as reference only and keeps KS/EX separate',()=>{
    const pipe={...record(),name:'Siena 320 KS',maker:'Savinelli',finish:'Smooth',bowl_diameter_mm:20};
    const ref=match({name:'Siena 320 KS',maker:'Savinelli',shape_number:'320 KS',bowl_diameter_mm:23,shape:'Author',finish:'Smooth'},'320 KS, smooth');
    const p=buildCatalogProposal('pipe',pipe,[ref]).proposal;
    expect(p.rows.map(r=>r.key)).toContain('shape');
    expect(p.rows.map(r=>r.key)).not.toContain('bowl_diameter_mm');
    expect(p.observations.find(r=>r.key==='bowl_diameter_mm')).toMatchObject({current:20,documented:23});
    expect(buildCatalogProposal('pipe',{...pipe,name:'Siena 320 EX'},[ref]).status).toBe('identityMismatch');
  });
  it('does not offer another vintage, whiskey proof or missing cigar size for bulk',()=>{
    const wine={...record(),name:'Lytton Springs',producer:'Ridge Vineyards',vintage:2023};
    const rw=match({name:'Lytton Springs 2022',producer:'Ridge Vineyards',vintage:2022,region:'Sonoma County'},'2022 vintage');
    expect(buildCatalogProposal('wine',wine,[rw]).status).toBe('identityMismatch');
    const bottle={...record(),name:'Expression',distillery:'Maker',abv:45};
    const rb=match({name:'Expression',distillery:'Maker',abv:47,type:'Bourbon'},'94 proof');
    expect(buildCatalogProposal('bottle',bottle,[rb]).status).toBe('identityMismatch');
    const cigar={...record(),name:'Serie V Melanio Robusto',brand:'Oliva',vitola:'Robusto'};
    const rc=match({name:cigar.name,brand:'Oliva',vitola:'Robusto',line:'Serie V Melanio',ring_gauge:52,length_inches:5,wrapper:'Ecuador'},'5 × 52');
    expect(buildCatalogProposal('cigar',cigar,[rc]).proposal.identity).toBe('confirmVariant');
  });
  it('requires valid numeric evidence for cigar variants and accepts equivalent decimal representations',()=>{
    const cigar={...record(),name:'Serie V Melanio Robusto',brand:'Oliva',vitola:'Robusto',ring_gauge:52,length_inches:5.5};
    const rc=match({name:cigar.name,brand:'Oliva',vitola:'Robusto',line:'Serie V Melanio',ring_gauge:'52',length_inches:'5.50',wrapper:'Ecuador'},'5.5 × 52');
    expect(buildCatalogProposal('cigar',cigar,[rc]).proposal.identity).toBe('exact');
    const malformed={...cigar,length_inches:'5-5'};
    expect(buildCatalogProposal('cigar',malformed,[rc]).proposal.identity).toBe('confirmVariant');
  });
  it('rejects unsupported fields and enum values, including invented cut',()=>{
    const r=record({cut:'Ribbon'});
    const m=match({cut:'Unsupported',blend_type:'Unrecognized',production_status:'Open'});
    const p=buildCatalogProposal('blend',r,[m]).proposal;
    expect(p.rows.map(r=>r.key)).toEqual(['tobacco_components']);
  });
  it('paginates owned rows and deduplicates product lookups while separately reporting errors and misses',async()=>{
    const {api}=fakeApi({TobaccoBlend:[record(),record({id:'b2'}),record({id:'b3',name:'Missing'}),record({id:'b4',name:'Unavailable'}),record({id:'b5',name:'secret@example.com'}),record({id:'b6',created_by_id:'other'})]});
    const look=vi.fn(async(q)=>{if(q.includes('Unavailable'))throw Error('network');if(q.includes('Missing'))return [];return [match()];});
    const r=await scanCatalog(api,user,{lookupFn:look});
    expect(r.stats).toMatchObject({checked:4,review:2,notFound:1,errors:1,skipped:1});
    expect(look).toHaveBeenCalledTimes(3);
    expect(JSON.stringify(look.mock.calls)).not.toContain('Private');
    Object.values(CATALOG_KINDS).forEach(({entity})=>{expect(api.entities[entity].filter).toHaveBeenCalled();expect(api.entities[entity].updateMany).not.toHaveBeenCalled();});
  });
  it('rejects ambiguous targeted scans before reading any collection',async()=>{
    const {api}=fakeApi({TobaccoBlend:[record()]});
    await expect(scanCatalog(api,user,{target:'b'})).rejects.toThrow('Target requires exactly one catalog kind');
    expect(api.entities.TobaccoBlend.filter).not.toHaveBeenCalled();
  });
  it('scans more than the default page size',async()=>{
    const {api}=fakeApi({TobaccoBlend:Array.from({length:205},(_,i)=>record({id:'b'+i}))});
    const lookupFn=vi.fn(async()=>[match()]);
    const r=await scanCatalog(api,user,{kinds:['blend'],lookupFn});
    expect(r.stats.checked).toBe(205);expect(lookupFn).toHaveBeenCalledTimes(1);
  });
  it('never scans or commits when the account changed',async()=>{
    const {api}=fakeApi({TobaccoBlend:[record()]});
    api.auth.me.mockResolvedValue({id:'other',email:user.email});
    await expect(scanCatalog(api,user)).rejects.toThrow('Account changed');
    await expect(commitCatalogProposal(api,user,getProposal(),{keys:['blend_type'],confirmed:true})).rejects.toThrow('Account changed');
    expect(api.entities.TobaccoBlend.updateMany).not.toHaveBeenCalled();
  });
  it('writes only the reviewed selected field after approval and records source evidence',async()=>{
    const {api,rows}=fakeApi({TobaccoBlend:[record()]});
    const p=getProposal();
    const opt={keys:['blend_type'],lookupFn:async()=>[match()]};
    await expect(commitCatalogProposal(api,user,p,opt)).rejects.toThrow('Approval');
    expect(api.entities.TobaccoBlend.updateMany).not.toHaveBeenCalled();
    const result=await commitCatalogProposal(api,user,p,{...opt,confirmed:true});
    expect(result.updated.blend_type).toBe('Burley');
    expect(api.entities.TobaccoBlend.updateMany).toHaveBeenCalledWith({id:'b',updated_date:date,created_by_id:user.id},{$set:{blend_type:'Burley'}});
    expect(rows.TobaccoBlend[0]).toMatchObject({notes:'Private',rating:5,production_status:'Open'});
    expect(api.entities.CollectionActivity.create).toHaveBeenCalledWith(expect.objectContaining({record_id:'b',changed_fields:['blend_type'],detail:expect.stringContaining('https://example.com/spec')}));
  });
  it('rejects stale records, novel selected fields, changed evidence and conflicting ownership',async()=>{
    const p=getProposal(),options={keys:['blend_type'],confirmed:true,lookupFn:async()=>[match()]};
    const a=fakeApi({TobaccoBlend:[record({updated_date:'later'})]}).api;
    await expect(commitCatalogProposal(a,user,p,options)).rejects.toThrow('Record changed');
    const b=fakeApi({TobaccoBlend:[record()]}).api;
    await expect(commitCatalogProposal(b,user,p,{...options,keys:['rating']})).rejects.toThrow('Invalid selection');
    await expect(commitCatalogProposal(b,user,p,{...options,lookupFn:async()=>[match({blend_type:'English'})]})).rejects.toThrow('Evidence changed');
    const c=fakeApi({TobaccoBlend:[record({created_by_id:'other'})]}).api;
    await expect(commitCatalogProposal(c,user,p,options)).rejects.toThrow();
    for(const api of [a,b,c])expect(api.entities.TobaccoBlend.updateMany).not.toHaveBeenCalled();
  });
  it('rejects a concurrent write at the conditional save boundary without recording success',async()=>{
    const {api,rows}=fakeApi({TobaccoBlend:[record()]});
    api.entities.TobaccoBlend.updateMany.mockImplementationOnce(async()=>{rows.TobaccoBlend[0].updated_date='concurrent';return {success:true,updated:0,has_more:false};});
    await expect(commitCatalogProposal(api,user,getProposal(),{keys:['blend_type'],confirmed:true,lookupFn:async()=>[match()]})).rejects.toThrow('Record changed');
    expect(rows.TobaccoBlend[0].blend_type).toBe('Virginia');
    expect(api.entities.CollectionActivity.create).not.toHaveBeenCalled();
  });
  it('reports audit failure without falsely declaring a verified record save failed',async()=>{
    const {api}=fakeApi({TobaccoBlend:[record()]});
    api.entities.CollectionActivity.create.mockRejectedValue(Error('log failed'));
    const result=await commitCatalogProposal(api,user,getProposal(),{keys:['blend_type'],confirmed:true,lookupFn:async()=>[match()]});
    expect(result.auditSaved).toBe(false);expect(result.updated.blend_type).toBe('Burley');
  });
  it('strict catalog lookup differentiates service errors from an actual miss',async()=>{
    const opts={url:'https://catalog.example.com',key:'public',strict:true};
    await expect(lookupCommercialReferenceName('Some product','blend',{...opts,fetchImpl:async()=>({ok:true,json:async()=>[]})})).resolves.toEqual([]);
    await expect(lookupCommercialReferenceName('Some product','blend',{...opts,fetchImpl:async()=>({ok:false})})).rejects.toThrow('Catalog unavailable');
  });
  it('weekly checks are device/account scoped and store no private record content',()=>{
    const items=new Map(),store={getItem:k=>items.get(k),setItem:(k,v)=>items.set(k,v)};
    expect(catalogCheckDue(loadCatalogCheck(store,user),1000)).toBe(true);
    saveCatalogCheck(store,user,{enabled:true,lastRun:1000,pending:3,proposals:[record()]});
    expect(catalogCheckDue(loadCatalogCheck(store,user),1000+CHECK_INTERVAL-1)).toBe(false);
    expect(catalogCheckDue(loadCatalogCheck(store,user),1000+CHECK_INTERVAL)).toBe(true);
    expect(loadCatalogCheck(store,{id:'other'}).pending).toBe(0);
    expect([...items.values()][0]).not.toContain('Haunted');
    saveCatalogCheck(store,user,{enabled:false,lastRun:0,pending:3});
    expect(catalogCheckDue(loadCatalogCheck(store,user),1000)).toBe(false);
  });
});

it('persists recovery evidence before mutation and leaves verified intent on audit failure',async()=>{
 const {api}=fakeApi({TobaccoBlend:[record()]});
 let intent;
 api.entities.CatalogAuditIntent={
  create:vi.fn(async draft=>(intent={...draft,id:'intent',created_by:user.email,updated_date:'r1'})),
  filter:vi.fn(async(q,sort,limit,skip)=>!skip&&intent&&Object.entries(q).every(([k,v])=>intent[k]===v)?[intent]:[]),
  updateMany:vi.fn(async(q,ops)=>{if(!Object.entries(q).every(([k,v])=>intent[k]===v))return {success:true,updated:0};intent={...intent,...ops.$set,updated_date:'r2'};return {success:true,updated:1,has_more:false};})
 };
 api.entities.CollectionActivity.create.mockRejectedValueOnce(Error('offline'));
 const result=await commitCatalogProposal(api,user,getProposal(),{keys:['blend_type'],confirmed:true,lookupFn:async()=>[match()]});
 expect(result.auditSaved).toBe(false);
 expect(intent.status).toBe('verified');
 expect(intent.saved_revision).toBe('new');
 expect(api.entities.CatalogAuditIntent.create.mock.invocationCallOrder[0]).toBeLessThan(api.entities.TobaccoBlend.updateMany.mock.invocationCallOrder[0]);
 expect(api.entities.CollectionActivity.create).toHaveBeenCalledWith(expect.objectContaining({recovery_id:'intent'}));
});

it('keeps conflicting production counts as observations rather than writable corrections',()=>{
 const pipe=record({name:'Pipe of the Year',maker:'Brigham',edition_size:null});
 const ref=match({name:pipe.name,maker:'Brigham',production_count:125},'numbered edition');
 for(const fields of [{production_classification:'standard'},{production_classification:'unique'},{edition_number:126}]){
  const p=buildCatalogProposal('pipe',{...pipe,...fields},[ref]).proposal;
  expect(p.rows.some(r=>r.key==='production_count')).toBe(false);
  expect(p.observations.some(r=>r.key==='production_count')).toBe(true);
 }
});

it('remembers the opt-out globally but tracks successful scans by enabled scope',()=>{
 const cache=new Map(),store={getItem:key=>cache.get(key),setItem:(key,value)=>cache.set(key,value)};
 saveCatalogCheck(store,user,{enabled:true,lastRun:1000,pending:1});
 expect(loadCatalogCheck(store,user,['pipe','blend']).lastRun).toBe(0);
 saveCatalogCheck(store,user,{enabled:true,lastRun:2000,pending:2},['pipe','blend']);
 expect(loadCatalogCheck(store,user,['blend','pipe'])).toMatchObject({lastRun:2000,pending:2});
 expect(loadCatalogCheck(store,user,['pipe','blend','wine'])).toMatchObject({lastRun:0,pending:0});
 saveCatalogCheck(store,user,{enabled:false,lastRun:0,pending:0},['pipe','blend','wine']);
 expect(loadCatalogCheck(store,user,['pipe','blend'])).toMatchObject({enabled:false,lastRun:2000});
});
it('backs off transient automatic scan failures for one hour without delaying an expired backoff',()=>{
 const cache=new Map(),store={getItem:key=>cache.get(key),setItem:(key,value)=>cache.set(key,value)};
 saveCatalogCheck(store,user,{enabled:true,lastRun:0,pending:2,retryAfter:3601000,invalidatedAt:1000},['wine']);
 const state=loadCatalogCheck(store,user,['wine']);
 expect(catalogCheckDue(state,1000)).toBe(false);
 expect(catalogCheckDue(state,3601000)).toBe(true);
 expect(catalogCheckDue(state,0)).toBe(true);
 expect(state.invalidatedAt).toBe(1000);
});

it('isolates test-data check state and preferences from production on the same device',()=>{
 const items=new Map(),store={getItem:k=>items.get(k),setItem:(k,v)=>items.set(k,v)};
 saveCatalogCheck(store,user,{enabled:true,lastRun:1000,pending:7},['pipe'],'prod');
 expect(loadCatalogCheck(store,user,['pipe'],'dev')).toMatchObject({enabled:true,lastRun:0,pending:0});
 saveCatalogCheck(store,user,{enabled:false,lastRun:2000,pending:0},['pipe'],'dev');
 expect(loadCatalogCheck(store,user,['pipe'],'prod')).toMatchObject({enabled:true,lastRun:1000,pending:7});
 expect(loadCatalogCheck(store,user,['pipe'],'dev')).toMatchObject({enabled:false,lastRun:2000,pending:0});
});
