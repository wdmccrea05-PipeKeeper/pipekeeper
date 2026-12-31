import {describe,it,expect} from 'vitest';
import {runReport,buildReportContext} from '@/lib/reports/reportCatalog';
import {analyzeBlendCoverage,isBlendCoverageRequest} from '@/lib/reports/blendCoverage';
import {isCatalogComparisonEligible,isStockedCatalogBlend,compareCatalogBlendRows,catalogBlendQuantity} from '@/lib/collection/catalogPairingScope';
import {buildPairingInsights} from '@/lib/reports/pairingInsightsEngine';
import {detectReportRequest} from '@/lib/curator/curatorGrounding';
const pipe=(id,extra={})=>({id,name:'Pipe '+id,focus:['Virginia'],shape:'Billiard',bowl_material:'Briar',bowl_diameter_mm:20,bowl_depth_mm:42,...extra});
const blend=(id,extra={})=>({id,name:'Blend '+id,blend_type:'Virginia',blend_family:'Virginia',cut:'Flake',tobacco_components:['Virginia'],is_aromatic:false,bulk_total_quantity_oz:2,...extra});
const blends=[...Array.from({length:5},(_,i)=>blend('v'+i)),blend('e',{blend_type:'English',blend_family:'English',cut:'Ribbon',tobacco_components:['Latakia','Virginia','Oriental']}),blend('zero',{bulk_total_quantity_oz:0}),blend('excluded',{ai_excluded:true})];
const data={pipes:[pipe('a'),pipe('b')],blends,smokingLogs:[{id:'l',pipe_id:'b',blend_id:'e',date:'2026-01-01'}]};
const result=d=>runReport('blend-coverage',buildReportContext({data:d,generatedAt:new Date('2026-12-30')}));
const rows=r=>r.tables.find(t=>t.id==='every-blend').rows;
describe('blend-first coverage',()=>{
 it('scores every eligible record, preserves exclusion reasons and identifies omitted top-five records',()=>{
   const r=result(data);expect(r.empty).toBeFalsy();
   expect(rows(r)).toHaveLength(8);
   const e=rows(r).find(b=>b.id==='e');
   expect(e).toMatchObject({category:'Outside top five',topFive:0,logCount:1,historyCategory:'No linked record in last 90 days'});
   expect(e.bestPipe).toContain('Pipe a'); expect(e.bestPipe).toContain('Pipe b');
   expect(e.scoreBreakdown).toContain('chamber Geometry');
   expect(rows(r).find(b=>b.id==='zero').category).toBe('Not evaluated');
   expect(rows(r).find(b=>b.id==='excluded').evidence).toBe('Excluded by collector');
   expect(r.tables.find(t=>t.id==='identical-top-five').rows).toHaveLength(1);
 });
 it('models a no-loss classification alternative, preserves records and separates recorded history from scoring',()=>{
   const before=JSON.stringify(data);const r=result(data);
   const scenario=r.tables.find(t=>t.id==='coverage-scenarios').rows[0];
   expect(scenario).toMatchObject({name:'Pipe b',to:'English',approvalEligible:true,before:5,after:6});
   const noHistory=result({...data,smokingLogs:[]});
   const s=noHistory.tables.find(t=>t.id==='coverage-scenarios').rows[0];
   expect(s.approvalEligible).toBe(false);
   const otherHistory=result({...data,smokingLogs:[{id:'other-family',pipe_id:'a',blend_id:'v0',condition_observation:'Inspection recorded'}]});
   const options=otherHistory.balancingCandidates.filter(x=>x.id==='a'&&x.family==='English');
   expect(options.length).toBeGreaterThan(0);
   expect(options[0].evidence).toContain('Whole pipe history: 1 linked journal entry');
   expect(options[0].evidence).toContain('No linked journal entries for this proposed family');
   expect(options[0].approvalEligible).toBe(false);
   expect(rows(r).map(x=>[x.id,x.score,x.bestPipe])).toEqual(rows(noHistory).map(x=>[x.id,x.score,x.bestPipe]));
   expect(JSON.stringify(data)).toBe(before);
 });
 it('does not claim complete coverage or propose a change with an incomplete matrix',()=>{
  const ctx=buildReportContext({data,pairing:{pairingChart:[{pipeId:'a',name:'Pipe a',matches:[{blendId:'v0',blendName:'Blend v0',score:8}]}]}});
  const r=analyzeBlendCoverage(ctx);
  expect(rows(r).find(x=>x.id==='v0').category).toBe('Partial matrix');
  expect(r.tables.find(t=>t.id==='coverage-scenarios').rows).toEqual([]);
 });
 it('does not override explicit aromatic constraints or excluded pipes',()=>{
   const d={...data,pipes:[pipe('a',{focus:['Non-Aromatic','Virginia']}),pipe('b',{focus:['Non-Aromatic','Virginia'],ai_excluded:true})]};
   const r=result(d);
   expect(r.tables.find(t=>t.id==='coverage-scenarios').rows).toHaveLength(0);
   expect(rows(r).find(x=>x.id==='e').bestPipe).not.toContain('Pipe b');
 });
 it('routes natural coverage requests while keeping mutations out of report routing',()=>{
   for(const t of ['Show me underused blends','Review top five across my pipes','Best pipe for each blend','Collection coverage'])expect(isBlendCoverageRequest(t)).toBe(true);
   expect(detectReportRequest('Show me blend coverage')?.reportId).toBe('blend-coverage');
   expect(isBlendCoverageRequest('Change blend coverage')).toBe(false);
   expect(isBlendCoverageRequest('Where can I buy underused blends')).toBe(false);
 });
});

describe('shared catalog comparison scope',()=>{
  it('preserves historical and collector-only records but never ranks them',()=>{
    const d={...data,pipes:[pipe('a'),pipe('b',{scope:'collector_only'})],blends:[...blends,blend('private',{scope:'collector_only'}),blend('wish',{wishlist:true})]};
    const r=result(d);
    expect(rows(r).find(x=>x.id==='private').evidence).toBe('Excluded by collector');
    expect(rows(r).find(x=>x.id==='wish').score).toBeNull();
    expect(r.kpis.find(k=>k.label==='Eligible pipe records').value).toBe(1);
    expect(isCatalogComparisonEligible(d.pipes[1])).toBe(false);
    expect(d.blends.filter(isStockedCatalogBlend)).toHaveLength(6);
  });
  it('keeps legacy container quantity and deterministic technical tie ordering',()=>{
    expect(catalogBlendQuantity({tin_total_quantity_oz:0,tin_size_oz:2,tin_total_tins:3})).toBe(6);
    const entries=[{name:'A',score:9,technicalScore:7,confidence:1},{name:'Z',score:9,technicalScore:8,confidence:.6},{name:'B',score:9,technicalScore:8,confidence:.9}];
    expect(entries.sort(compareCatalogBlendRows).map(r=>r.name)).toEqual(['B','Z','A']);
  });
  it('explains score gaps and physical distinctions instead of assuming identical labels are duplicate pipes',()=>{
    const r=result({...data,pipes:[pipe('a'),pipe('b',{bowl_depth_mm:55})]});
    expect(rows(r).find(b=>b.id==='e').gapMargin).toBeGreaterThanOrEqual(0);
    expect(r.tables.find(t=>t.id==='identical-top-five').rows[0].physicalEvidence).toContain('Internal depth');
  });
  it('uses resolved bowl-specific records without double-counting parent coverage',()=>{
    const multi=pipe('a',{interchangeable_bowls:[{bowl_variant_id:'v',name:'Narrow',bowl_diameter_mm:16,bowl_depth_mm:50,focus:['Virginia']},{bowl_variant_id:'e',name:'Wide',bowl_diameter_mm:25,bowl_depth_mm:35,focus:['English']}]});
    const d={...data,pipes:[multi]};
    const engine=buildPairingInsights({pipes:[multi],blends:blends.filter(isStockedCatalogBlend),blendsPerPipe:6});
    expect(engine.pipeRows).toHaveLength(1);
    expect(engine.pipeRows[0].matches.find(m=>m.blendId==='e').variantName).toBe('Pipe a - Wide');
    const r=result(d),e=rows(r).find(x=>x.id==='e');
    expect(e.bestPipe).toBe('Pipe a - Wide');
    expect(e.pipeProfile).toContain('25 × 35 mm');
    expect(e.bestPipeIds).toEqual(['a']);
  });
});

import {reviewCatalogEvidence} from '@/lib/collection/catalogEvidenceReview';
import {explainReport} from '@/lib/curator/curatorReporting';
describe('coverage evidence verification',()=>{
 it('flags geometric contradictions and missing recorded evidence without mutating the catalog',()=>{
   const p=pipe('a',{bowl_width_mm:18,bowl_height_mm:38,focus:['Virginia','Va']});
   const b=blend('b',{blend_type:'Aromatic',is_aromatic:false});
   const input=JSON.stringify([p,b]);
   const records=reviewCatalogEvidence([p],[b]);
   const pr=records.find(r=>r.id==='a'),br=records.find(r=>r.id==='b');
   expect(pr.issues).toContain('Internal diameter');
   expect(pr.issues).toContain('Internal depth');
   expect(br.issues).toContain('explicit non-aromatic flag differ');
   expect(br.missing).toContain('Recognized strength');
   expect(JSON.stringify([p,b])).toBe(input);
 });
 it('detects four-of-five overlap without treating distinct ranking sets as duplicate identities',()=>{
   const matrix=['a','b'].map((id,i)=>({pipeId:id,name:'Pipe '+id,matches:[...blends.slice(0,4),blends[i?5:4],blends[i?4:5]].map((b,j)=>({blendId:b.id,blendName:b.name,score:10-j*.3}))}));
   const ctx=buildReportContext({data,pairing:{pairingChart:matrix}});
   const r=analyzeBlendCoverage(ctx);
   expect(r.tables.find(t=>t.id==='identical-top-five').rows).toHaveLength(0);
   const near=r.tables.find(t=>t.id==='near-overlap').rows;
   expect(near).toHaveLength(1);
   expect(near[0].distinct).toContain('Blend e');
   expect(r.tables.find(t=>t.id==='identical-top-three').rows).toHaveLength(1);
   expect(r.tables.find(t=>t.id==='ranking-concentration').rows[0].topThree).toBe(2);
   expect(r.tables.find(t=>t.id==='coverage-scenarios').rows).toHaveLength(0);
 });
 it('makes confidence, review outcomes and follow-up evidence available in the actual report',()=>{
   const r=result({...data,pipes:[pipe('a',{bowl_width_mm:18}),pipe('b')]});
   expect(rows(r).find(b=>b.id==='v0').evidenceQuality).toContain('recorded-data confidence');
   expect(r.tables.find(t=>t.id==='identical-top-five').rows[0].scenarioReview).toContain('compared');
   const explanation=explainReport({result:r,question:'What measurements should I verify?'});
   expect(explanation.answer).toContain('Internal diameter');
   expect(explanation.groundedOn).toContain('Catalog evidence verification register');
   expect(explanation.answer).toContain('no saved classification has been changed');
 });
});

describe('collection-wide evidence integrity',()=>{
 it('labels the matrix provisional and records exact values without changing scores or records',()=>{
   const d={...data,pipes:[pipe('a',{bowl_width_mm:18}),pipe('b')]};
   const before=JSON.stringify(d),r=result(d);
   expect(r.insights.find(i=>i.title==='Catalog evidence verification').text).toContain('1 eligible pipe record(s)');
   expect(rows(r).filter(row=>row.score!=null).every(row=>row.evidenceStatus.startsWith('Provisional'))).toBe(true);
   expect(r.tables.find(t=>t.id==='catalog-evidence-review').rows.find(row=>row.id==='a').recordedValues).toContain('External width: 18 mm');
   expect(r.tables.find(t=>t.id==='coverage-scenarios').rows.every(s=>!s.approvalEligible)).toBe(true);
   expect(JSON.stringify(d)).toBe(before);
 });
 it('guards approval on contradictory bowl-specific evidence and reports the parent once',()=>{
   const d={...data,pipes:[pipe('a',{interchangeable_bowls:[{bowl_variant_id:'x',name:'First',bowl_diameter_mm:42,bowl_width_mm:42,bowl_depth_mm:40},{bowl_variant_id:'y',name:'Second',bowl_diameter_mm:43,bowl_width_mm:42,bowl_depth_mm:40}]}),pipe('b')]};
   const r=result(d);
   expect(r.insights.find(i=>i.title==='Catalog evidence verification').text).toContain('1 eligible pipe record(s)');
   expect(r.tables.find(t=>t.id==='catalog-evidence-review').rows.filter(row=>row.id==='a'&&row.materialConflict)).toHaveLength(2);
   expect(r.tables.find(t=>t.id==='coverage-scenarios').rows.every(s=>!s.approvalEligible)).toBe(true);
 });
});

it('reports journal evidence by actual bowl without changing model scores or treating absent history as a match',()=>{
 const multi=pipe('a',{interchangeable_bowls:[{bowl_variant_id:'v',name:'Narrow',bowl_diameter_mm:16,bowl_depth_mm:50},{bowl_variant_id:'e',name:'Wide',bowl_diameter_mm:25,bowl_depth_mm:35}]});
 const input={...data,pipes:[multi,pipe('b')],smokingLogs:[
  {id:'v',pipe_id:'a',bowl_variant_id:'v',blend_id:'v0',duration_minutes:15,condition_observation:'seal inspection'},
  {id:'e',pipe_id:'a',bowl_variant_id:'e',blend_id:'e',duration_minutes:45,residual_aroma_observation:'none'},
  {id:'p',pipe_id:'a',blend_id:'e',duration_minutes:33},
  {id:'out',pipe_id:'other',blend_id:'e',duration_minutes:100}
 ]};
 const r=result(input),journal=r.tables.find(t=>t.id==='pipe-journal-evidence').rows;
 expect(journal.map(x=>[x.name,x.scope,x.medianDuration])).toEqual([['Pipe a','Narrow',15],['Pipe a','Wide',45],['Pipe a','Bowl unspecified — parent record only',33],['Pipe b','No linked history',null]]);
 expect(journal.find(x=>x.scope==='Wide').observations).toContain('Residual aroma: none');
 expect(rows(r).map(r=>[r.id,r.score,r.bestPipe])).toEqual(rows(result({...input,smokingLogs:[]})).map(r=>[r.id,r.score,r.bestPipe]));
});

it('checks narrow additional classification and withholds approval when evidence conflicts',()=>{
 const d={...data,smokingLogs:[]};
 const r=result(d);
 expect(r.balancingCandidates.some(c=>c.next.includes('Virginia')&&c.next.includes('English'))).toBe(true);
 const documented=r.balancingCandidates.filter(c=>c.verificationEligible);
 expect(documented.length).toBeGreaterThan(0);
 expect(documented.every(c=>!c.approvalEligible&&c.gain>=0)).toBe(true);
 const conflict=result({...d,pipes:[pipe('a',{bowl_width_mm:18}),pipe('b')]});
 expect(conflict.balancingCandidates.every(c=>!c.verificationEligible&&!c.approvalEligible)).toBe(true);
});
