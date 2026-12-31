import {describe,it,expect} from 'vitest';
import {uniqueJournalRecords,summarizeJournalEvidence,pipeJournalGroups,journalEvidenceSentence} from '../journalEvidence';
import {historicalCaution} from '@/lib/collection/balancingWorkflow';
import {buildPairingInsights} from '@/lib/reports/pairingInsightsEngine';
import {balancingReviewLink} from '@/lib/collection/balancingRoute';
const pipe={id:'p',name:'Pipe',focus:['Virginia'],interchangeable_bowls:[{bowl_variant_id:'a',name:'A'},{bowl_variant_id:'b',name:'B'}]};
describe('journal evidence',()=>{
 it('deduplicates ID records but retains distinct legacy entries; excludes invalid and blank fields',()=>{
  const logs=[{id:'l',duration_minutes:42,session_rating:4,recorded_quantity_grams:0,condition_observation:'dry',residual_aroma_observation:'none',date:'2026-01-01'},{id:'l',duration_minutes:80},{duration_minutes:18},{duration_minutes:18},{duration_minutes:'',session_rating:2.5,recorded_quantity_grams:-1},{duration_minutes:1441,condition_observation:'   '}];
  expect(uniqueJournalRecords(logs)).toHaveLength(5);
  expect(summarizeJournalEvidence(logs)).toMatchObject({logs:5,durationCount:3,medianDuration:18,ratingCount:1,quantityCount:1,conditionCount:1,residualCount:1,latestResidual:{text:'none',date:'2026-01-01'}});
 });
 it('keeps missing/retired/other bowl associations separate',()=>{
  const logs=[{pipe_id:'p',bowl_variant_id:'a',duration_minutes:15},{pipe_id:'p',bowl_variant_id:'b',duration_minutes:30},{pipe_id:'p',duration_minutes:50},{pipe_id:'p',bowl_variant_id:'old',duration_minutes:70},{pipe_id:'other',bowl_variant_id:'a',duration_minutes:100}];
  const buckets=pipeJournalGroups(pipe,logs);
  expect(buckets.map(x=>[x.scope,x.medianDuration])).toEqual([['A',15],['B',30],['Bowl unspecified — parent record only',50],['Unverified historical bowl ID: old',70]]);
 });
 it('requires review of condition observations without falsely asserting aromatic residue',()=>{
  const h=historicalCaution(pipe,['English'],{blends:[],smokingLogs:[{pipe_id:'p',bowl_variant_id:'b',condition_observation:'crack noted',residual_aroma_observation:'none'}]});
  expect(h.aromaticCaution).toBe(false);expect(h.warning).toContain('Recorded condition or residual-aroma observations');expect(h.warning).not.toContain('potential ghosting');
  expect(journalEvidenceSentence(h.journal,{includeNotes:true})).toContain('crack noted');
  expect(h.bowlHistory[0].scope).toBe('B');
 });
 it('does not change existing score values when new journal observations, ratings or duration are recorded',()=>{
  const p={id:'p',name:'P',focus:['Virginia'],shape:'Billiard',bowl_material:'Briar',bowl_diameter_mm:20,bowl_depth_mm:40};
  const blends=[{id:'v',name:'V',blend_type:'Virginia',cut:'Flake',tobacco_components:['Virginia'],bulk_total_quantity_oz:2},{id:'e',name:'E',blend_type:'English',cut:'Ribbon',tobacco_components:['Virginia','Latakia'],bulk_total_quantity_oz:2}];
  const matrix=smokingLogs=>buildPairingInsights({pipes:[p],blends,smokingLogs}).pipeRows.map(r=>r.matches.map(m=>[m.blendId,m.score,m.confidence]));
  expect(matrix([{pipe_id:'p',blend_id:'e',duration_minutes:85,session_rating:5,recorded_quantity_grams:6,condition_observation:'recorded note'}])).toEqual(matrix([]));
 });
 it('preserves the goal when opening the only collection-level approval workflow',()=>{
  expect(balancingReviewLink('coverage')).toEqual({to:'/Insights?tab=pairings&balancing=1&goal=coverage',label:'Review & apply collection balancing'});
  expect(balancingReviewLink('unknown').to).toContain('goal=balanced');
 });
});
