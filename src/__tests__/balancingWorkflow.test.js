import {describe,it,expect} from 'vitest';
import {createBalancingPlan,historicalCaution,validateBalancingSelection,balancingFingerprint,rankingDistribution} from '@/lib/collection/balancingWorkflow';
const pipe=(id,focus=['Virginia'])=>({id,name:'Pipe '+id,focus,shape:'Billiard',bowl_material:'Briar',bowl_diameter_mm:20,bowl_depth_mm:42});
const blend=(id,type='Virginia',cut='Flake')=>({id,name:'Blend '+id,blend_type:type,blend_family:type,cut,tobacco_components:[type],bulk_total_quantity_oz:2});
const fixture={pipes:[pipe('a'),pipe('b')],blends:[...Array.from({length:5},(_,i)=>blend('v'+i)),blend('e','English','Ribbon')],smokingLogs:[{id:'l',pipe_id:'b',blend_id:'e'}],collectionActivity:[]};
describe('collection balancing workflow',()=>{
 it('creates a set of suggestions with existing labels, validates the whole set, and does not mutate data',()=>{
  const original=JSON.stringify(fixture);
  const plan=createBalancingPlan(fixture,{},'coverage');
  expect(plan.suggestions.length).toBeGreaterThan(0);
  expect(plan.impact.ok).toBe(true);
  expect(plan.impact.after.covered).toBeGreaterThanOrEqual(plan.impact.before.covered);
  expect(plan.impact.after.top5).toBeGreaterThanOrEqual(plan.impact.before.top5);
  expect(plan.suggestions.every(s=>s.next.length&&s.expected.length)).toBe(true);
  expect(new Set(plan.suggestions.map(s=>s.id)).size).toBe(plan.suggestions.length);
  expect(validateBalancingSelection(fixture,plan.profile,plan.suggestions).ok).toBe(true);
  expect(JSON.stringify(fixture)).toBe(original);
 });
 it('reports overlap by blend identity, not just score, and previews selected changes exactly',()=>{
  const row=(...ids)=>({matches:ids.map(blendId=>({blendId}))});
  expect(rankingDistribution([row('a','b','c'),row('c','a','b'),row('d','e','f')])).toEqual({slots:9,distinct:6,topSixShare:100,sharedPositions:3,identicalGroups:1});
  expect(rankingDistribution([row('a','b','c'),row('d','e','f'),row('g','h','i')])).toEqual({slots:9,distinct:9,topSixShare:67,sharedPositions:0,identicalGroups:0});
  const plan=createBalancingPlan(fixture,{},'coverage');
  const selected=plan.suggestions.slice(0,1);
  expect(plan.evaluator.evaluate(selected)).toEqual(validateBalancingSelection(fixture,plan.profile,selected));
  expect(plan.evaluator.evaluate(plan.suggestions)).toEqual(plan.impact);
  expect(plan.evaluator.evaluate([]).ok).toBe(false);
 });
 it('refuses stale or duplicate-target suggestions and detects inventory or profile changes',()=>{
  const plan=createBalancingPlan(fixture,{},'coverage'), s=plan.suggestions[0];
  expect(validateBalancingSelection(fixture,plan.profile,[s,s]).ok).toBe(false);
  expect(validateBalancingSelection({...fixture,pipes:fixture.pipes.map(p=>p.id===s.id?{...p,focus:['Changed']}:p)},plan.profile,[s]).ok).toBe(false);
  expect(balancingFingerprint({...fixture,blends:fixture.blends.slice(1)},plan.profile)).not.toBe(plan.fingerprint);
  expect(balancingFingerprint(fixture,{...plan.profile,specialization_goal:'balanced'})).not.toBe(plan.fingerprint);
 });
 it('warns about recorded prior aromatic roles and logged high-intensity aromatic history without asserting residue',()=>{
  const p=pipe('a',['Virginia']);
  const data={blends:[{...blend('ar','Aromatic'),is_aromatic:true,aromatic_intensity:'Heavy'}],smokingLogs:[{id:'l',pipe_id:'a',blend_id:'ar'},{id:'l',pipe_id:'a',blend_id:'ar'}],collectionActivity:[{id:'h',record_id:'a',record_entity:'Pipe',event_type:'specialization_changed',detail:'From: Heavy Aromatics · To: Virginia'}]};
  const review=historicalCaution(p,['English'],data);
  expect(review).toMatchObject({logs:1,aromatics:1,heavy:1});
  expect(review.warning).toContain('Prior aromatic designation');
  expect(review.warning).toContain('potential ghosting');
  expect(review.warning).toContain('does not establish actual residue');
  expect(historicalCaution(p,['English'],{blends:[],smokingLogs:[]}).uncertainty).toContain('unknown');
 });
});
