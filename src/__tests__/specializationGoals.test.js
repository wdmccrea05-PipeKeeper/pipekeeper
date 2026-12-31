import {describe,it,expect} from 'vitest';
import {SPECIALIZATION_GOALS,parseSpecializationGoal,resolveSpecializationGoal,rankSpecializationScenarios,withSpecializationGoal} from '@/lib/collection/specializationGoals';
import {catalogPreferences} from '@/lib/collection/pipeCatalogPreferences';
import {buildReportContext,runReport} from '@/lib/reports/reportCatalog';
const pipe=id=>({id,name:id,focus:['Virginia'],shape:'Billiard',bowl_material:'Briar',bowl_diameter_mm:20,bowl_depth_mm:42});
const blend=(id,family='Virginia')=>({id,name:id,blend_type:family,blend_family:family,cut:'Flake',tobacco_components:[family],bulk_total_quantity_oz:2});
const data={pipes:[pipe('a'),pipe('b')],blends:[...Array.from({length:5},(_,i)=>blend('v'+i)),blend('e','English')],smokingLogs:[{id:'l',pipe_id:'b',blend_id:'e',date:'2026-01-01'}]};
describe('specialization review goals',()=>{
 it('uses saved default, explicit overrides, and balanced fallback without mutating preferences',()=>{
  const profile=catalogPreferences({},{specialization_goal:'coverage'});
  expect(withSpecializationGoal(profile,'review the collection').specialization_goal).toBe('coverage');
  expect(withSpecializationGoal(profile,'goal: differentiation').specialization_goal).toBe('differentiation');
  expect(profile.specialization_goal).toBe('coverage');
  expect(resolveSpecializationGoal('invalid')).toBe('balanced');
  expect(parseSpecializationGoal('best match for this item')).toBeNull();
  expect(parseSpecializationGoal('goal: best match')).toBe('evidence');
  expect(parseSpecializationGoal('goal: reduce overlap')).toBe('differentiation');
  expect(SPECIALIZATION_GOALS.every(g=>g.example?.length>20)).toBe(true);
 });
 it('orders independent candidates differently by objective without favoring log volume',()=>{
   const c=[{id:'a',name:'A',gain:1,differentiation:1,evidenceFit:1,logs:1},{id:'b',name:'B',gain:4,differentiation:1,evidenceFit:.4,logs:50},{id:'c',name:'C',gain:1,differentiation:5,evidenceFit:.5},{id:'d',name:'D',gain:3,differentiation:4,evidenceFit:.8}];
   expect(SPECIALIZATION_GOALS.map(g=>rankSpecializationScenarios(c,g.id)[0].id)).toEqual(['d','a','b','c']);
   expect(c.map(x=>x.id)).toEqual(['a','b','c','d']);
 });
 it('keeps report scores and catalog records invariant across all objectives',()=>{
   const before=JSON.stringify(data);
   const reports=SPECIALIZATION_GOALS.map(g=>runReport('blend-coverage',buildReportContext({data,userProfile:{specialization_goal:g.id}})));
   const scores=r=>r.tables.find(t=>t.id==='every-blend').rows.map(x=>[x.id,x.score,x.bestPipe]);
   for(const [i,r] of reports.entries()){
     expect(scores(r)).toEqual(scores(reports[0]));
     expect(r.insights.find(x=>x.title==='Specialization review goal').text).toContain(SPECIALIZATION_GOALS[i].label);
     const options=r.tables.find(t=>t.id==='goal-alternatives').rows;
     expect(options).toHaveLength(4);
     expect(options.filter(x=>x.selected==='Selected review goal')).toHaveLength(1);
     expect(r.tables.find(t=>t.id==='coverage-scenarios').rows).toHaveLength(1);
   }
   expect(JSON.stringify(data)).toBe(before);
 });
});
