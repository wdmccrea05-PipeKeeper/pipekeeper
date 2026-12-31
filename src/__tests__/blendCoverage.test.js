import {describe,it,expect} from 'vitest';
import {runReport,buildReportContext} from '@/lib/reports/reportCatalog';
import {analyzeBlendCoverage,isBlendCoverageRequest} from '@/lib/reports/blendCoverage';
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
