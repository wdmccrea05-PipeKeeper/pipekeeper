import {describe,it,expect} from 'vitest';
import {createBalancingPlan,historicalCaution,validateBalancingSelection,balancingFingerprint,rankingDistribution,describeCollectionImpact,describeRoleReview} from '@/lib/collection/balancingWorkflow';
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
 it('explains before and after in sentences with actual peer records and no raw notes',()=>{
  const data={...fixture,pipes:fixture.pipes.map(p=>({...p,notes:'PRIVATE RAW TECHNICAL SENTINEL'}))};
  const plan=createBalancingPlan(data,{},'coverage');
  const proposal={id:'b',name:'Pipe b',expected:['Virginia'],next:['English'],family:'English',familyLogs:1,relevantBlendNames:['Blend e'],cutOnly:false,history:historicalCaution(data.pipes[1],['English'],data)};
  const comparison=plan.evaluator.evaluate([proposal],{explain:true});
  const detail=comparison.explanation.cards[0];
  expect(detail.current).toContain('Virginia');
  expect(detail.proposed).toContain('English');
  expect(detail.why.join(' ')).toContain('1 linked history record');
  expect(detail.why.join(' ')).toContain('20 mm wide and 42 mm deep');
  expect(detail.peers.find(p=>p.id==='a').reason).toContain('still carries Virginia');
  expect(detail.impact.join(' ')).toContain('current top five');
  expect(comparison.explanation.overall.join(' ')).toContain('eligible blend records');
  expect(JSON.stringify(comparison.explanation)).not.toContain('PRIVATE RAW TECHNICAL SENTINEL');
  const selected=plan.evaluator.evaluate(plan.suggestions,{explain:true});
  expect(selected.explanation.cards).toHaveLength(plan.suggestions.length);
  for(const c of selected.explanation.cards)expect(c.why.length).toBeGreaterThan(1);
 });
 it('differentiates unchanged and improved impact and makes unapproved alternatives explicit',()=>{
  const before={top5:19,concentration:69,identicalThree:4,covered:26,strong:26,designated:25,sharedFive:30};
  const summary=describeCollectionImpact(before,{...before,concentration:64,designated:46,sharedFive:18},26,false).join(' ');
  expect(summary).toContain('That number would stay the same');
  expect(summary).toContain('fall to 64%');
  expect(summary).toContain('decrease by 12');
  expect(summary).toContain('not ready to save');
  const role=describeRoleReview({dimension:'Family',category:'Virginia',blends:5,designatedCoverage:4,candidateId:'a',candidate:'Pipe a',coverage:'4/5'}).join(' ');
  expect(role).toContain('5 blend records');
  expect(role).toContain('no change has been selected');
  expect(role).toContain('4 of 5');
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
