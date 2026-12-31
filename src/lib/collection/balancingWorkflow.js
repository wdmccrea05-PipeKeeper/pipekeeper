import { buildReportContext, runReport } from '@/lib/reports/reportCatalog';
import { buildPairingInsights } from '@/lib/reports/pairingInsightsEngine';
import { analyzePipeCoverage } from '@/lib/reports/collectionStrategy';
import { isCatalogComparisonEligible, compareCatalogBlendRows } from './catalogPairingScope';
import { pipeCatalogProfile } from './pipeCatalogProfile';
import { currentSpecializations } from './specialization';
import { resolveSpecializationGoal, rankSpecializationScenarios } from './specializationGoals';

const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const order=v=>String(v||'').trim().toLowerCase();
const stable=v=>Array.isArray(v)?v.map(stable):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,stable(v[k])])):v;
export const balancingFingerprint=(data,profile)=>JSON.stringify(stable({pipes:[...(data.pipes||[])].sort((a,b)=>String(a.id).localeCompare(String(b.id))),blends:[...(data.blends||[])].sort((a,b)=>String(a.id).localeCompare(String(b.id))),smokingLogs:[...(data.smokingLogs||[])].sort((a,b)=>String(a.id).localeCompare(String(b.id))),collectionActivity:[...(data.collectionActivity||[])].sort((a,b)=>String(a.id).localeCompare(String(b.id))),profile}));
const aromatic=v=>/\baromatics?\b/i.test(String(v||''))&&!/\bnon[- ]aromatic\b/i.test(String(v||''));
const heavy=v=>/\b(heavy|strong|full|high)\b/i.test(String(v||''));
export function historicalCaution(pipe, next, data) {
  const byId=new Map((data.blends||[]).map(b=>[b.id,b]));
  const seen=new Set();
  const linked=(data.smokingLogs||[]).filter(l=>l.pipe_id===pipe.id).filter(l=>{const id=l.id||[l.pipe_id,l.blend_id,l.date].join(':');if(seen.has(id))return false;seen.add(id);return true;});
  const aromatics=linked.filter(l=>{const b=byId.get(l.blend_id);return b&&(b.is_aromatic===true||[b.blend_type,b.blend_family].some(aromatic));});
  const intense=aromatics.filter(l=>{const b=byId.get(l.blend_id);return heavy(b.aromatic_intensity)||heavy(b.blend_type)||heavy(b.blend_family);});
  const prior=currentSpecializations(pipe).filter(aromatic);
  const historicalLabels=new Set();
  for(const e of data.collectionActivity||[]){
    if(e.record_id!==pipe.id||e.record_entity!=='Pipe'||e.event_type!=='specialization_changed')continue;
    const before=String(e.detail||'').match(/From:\s*(.*?)(?:\s*·\s*To:|$)/i)?.[1];
    if(before)for(const label of before.split(',').map(s=>s.trim()).filter(aromatic))historicalLabels.add(label);
  }
  const former=[...historicalLabels];
  const addsNonAromatic=next.some(v=>!aromatic(v)&&!currentSpecializations(pipe).some(x=>order(x)===order(v))&&!/specialist$/i.test(v));
  if(!prior.length&&!former.length&&!aromatics.length)return {logs:linked.length,aromatics:0,heavy:0,warning:'',uncertainty:linked.length?'No linked aromatic blend identified; incomplete records cannot rule out prior exposure.':'No linked history; prior exposure is unknown.'};
  return {logs:linked.length,aromatics:aromatics.length,heavy:intense.length,warning:(addsNonAromatic?'New family designation may be affected by potential ghosting. ':'Review potential ghosting when interpreting a changed designation. ')+(prior.length?'Recorded aromatic designation: '+prior.join(', ')+'. ':'')+(former.length?'Prior aromatic designation in change history: '+former.join(', ')+'. ':'')+aromatics.length+' linked aromatic history record(s), including '+intense.length+' explicitly high-intensity record(s). Historical exposure does not establish actual residue; verify the record and condition before approval.',uncertainty:'Only existing linked records are counted.'};
}
function metrics(data, profile) {
  const ctx=buildReportContext({data,userProfile:profile});
  const raw=new Map([...(data.pipes||[]).map(r=>['pipe:'+r.id,r]),...(data.blends||[]).map(r=>['tobacco:'+r.id,r])]);
  const items=ctx.items.filter(i=>['pipe','tobacco'].includes(i.module)&&raw.has(i.module+':'+i.id)&&(i.module==='pipe'||i.quantity>0)&&isCatalogComparisonEligible(raw.get(i.module+':'+i.id))).map(i=>({...i,raw:raw.get(i.module+':'+i.id),specialization:currentSpecializations(raw.get(i.module+':'+i.id))}));
  const pipes=items.filter(i=>i.module==='pipe').map(i=>i.raw), blends=items.filter(i=>i.module==='tobacco').map(i=>i.raw);
  const pair=buildPairingInsights({pipes,blends,userProfile:profile,smokingLogs:data.smokingLogs||[],blendsPerPipe:Math.max(blends.length,1)});
  const rows=pair.pipeRows.map(r=>({...r,matches:[...r.matches].sort(compareCatalogBlendRows)}));
  return measureMetrics(items,rows,pipes,blends);
}
export function rankingDistribution(rows,n=3){
  const counts=new Map(),groups=new Map();let slots=0;
  for(const r of rows){const ids=[...new Set(r.matches.slice(0,n).map(m=>m.blendId))].sort();slots+=ids.length;for(const id of ids)counts.set(id,(counts.get(id)||0)+1);if(ids.length===n){const signature=JSON.stringify(ids);groups.set(signature,(groups.get(signature)||0)+1);}}
  return {slots,distinct:counts.size,topSixShare:slots?Math.round([...counts.values()].sort((a,b)=>b-a).slice(0,6).reduce((a,b)=>a+b,0)/slots*100):null,sharedPositions:[...counts.values()].reduce((sum,n)=>sum+n*(n-1)/2,0),identicalGroups:[...groups.values()].filter(n=>n>1).length};
}
function measureMetrics(items,rows,pipes,blends){
  const full=pipes.length>0&&blends.length>0&&rows.length===pipes.length&&rows.every(r=>new Set(r.matches.map(m=>m.blendId)).size===blends.length&&r.matches.every(m=>Number.isFinite(m.score)&&Number.isFinite(m.confidence)));
  const strategy=analyzePipeCoverage(items,{pairingChart:rows},{complete:full});
  const top=n=>new Set(rows.flatMap(r=>r.matches.slice(0,n).map(m=>m.blendId)));
  return {full,items,pipes,blends,top3:top(3),top5:top(5),distribution3:rankingDistribution(rows,3),distribution5:rankingDistribution(rows,5),covered:new Set(strategy.coverage.filter(b=>b.status==='Covered').map(b=>b.id)),strong:new Set(strategy.coverage.filter(b=>b.strongCount>0).map(b=>b.id)),lanes:new Map(strategy.lanes.map(l=>[l.dimension+':'+l.key,new Set(l.designatedBlendIds)])),rows};
}
const lost=(before,after)=>[...before].some(id=>!after.has(id));
const rowScores=m=>new Map(m.rows.flatMap(r=>r.matches.map(x=>[JSON.stringify([r.pipeId,x.blendId]),[x.score,x.technicalScore??x.technical_score,x.rawTechnicalScore??x.raw_technical_score,x.confidence]])));
const countLinks=m=>[...m.lanes.values()].reduce((a,b)=>a+b.size,0);
function summarize(m){return {top3:m.top3.size,top5:m.top5.size,covered:m.covered.size,strong:m.strong.size,designated:countLinks(m),concentration:m.distribution3.topSixShare,identicalThree:m.distribution3.identicalGroups,identicalFive:m.distribution5.identicalGroups,sharedThree:m.distribution3.sharedPositions,sharedFive:m.distribution5.sharedPositions};}
function compareSelection(before,after,suggestions){
  if(!before.full||!after.full)return {ok:false,reason:'Complete collection records and scores are needed.'};
  if(lost(before.covered,after.covered)||lost(before.strong,after.strong)||lost(before.top5,after.top5)||[...before.lanes].some(([k,v])=>lost(v,after.lanes.get(k)||new Set())))return {ok:false,reason:'This selection would remove an existing compatible, strong, top-five or category-designated blend record.'};
  if(after.top3.size<before.top3.size)return {ok:false,reason:'This selection would leave fewer distinct blend records in the top-three lists.'};
  const cutOnly=suggestions.filter(s=>s.cutOnly),oldScores=rowScores(before),newScores=rowScores(after);
  if(cutOnly.some(s=>[...oldScores].some(([k,v])=>JSON.parse(k)[0]===s.id&&!same(newScores.get(k),v))))return {ok:false,reason:'A cut annotation unexpectedly changes existing scores; retain it as a review note.'};
  const names=new Map(before.blends.map(b=>[b.id,b.name||b.id]));
  const difference=(a,b)=>[...a].filter(id=>!b.has(id)).map(id=>names.get(id)||id);
  return {ok:true,before:summarize(before),after:summarize(after),addedTop5:difference(after.top5,before.top5),addedTop3:difference(after.top3,before.top3),removedTop3:difference(before.top3,after.top3)};
}
/** Reuse canonical scores for untouched records; cache each changed record's
 * hypothetical row so alternatives can be compared without rescoring the whole inventory. */
export function createBalancingEvaluator(data,profile){
  const baseline=metrics(data,profile), cache=new Map();
  return {baseline:summarize(baseline),evaluate(suggestions){
    if(!suggestions.length)return {ok:false,reason:'No changes selected.'};
    const byId=new Map(suggestions.map(s=>[s.id,s]));
    if(byId.size!==suggestions.length)return {ok:false,reason:'More than one change targets the same pipe.'};
    if(!baseline.full)return {ok:false,reason:'Complete collection records and scores are needed.'};
    const changed=new Map();
    for(const s of suggestions){
      const p=baseline.pipes.find(p=>p.id===s.id);
      if(!p||!same(p.focus||[],s.expected)||!s.next?.length||same(s.expected,s.next))return {ok:false,reason:'A designation is unchanged, changed since review, or no longer eligible. Regenerate suggestions.'};
      const k=JSON.stringify([s.id,s.next]);
      if(!cache.has(k)){
        const pipe={...p,focus:s.next}, result=buildPairingInsights({pipes:[pipe],blends:baseline.blends,userProfile:profile,smokingLogs:data.smokingLogs||[],blendsPerPipe:baseline.blends.length});
        const row=result.pipeRows[0];
        cache.set(k,row?{pipe,row:{...row,matches:[...row.matches].sort(compareCatalogBlendRows)}}:null);
      }
      const value=cache.get(k);if(!value)return {ok:false,reason:'A hypothetical record could not be scored.'};changed.set(s.id,value);
    }
    const items=baseline.items.map(i=>i.module==='pipe'&&changed.has(i.id)?{...i,raw:changed.get(i.id).pipe,specialization:currentSpecializations(changed.get(i.id).pipe)}:i);
    const rows=baseline.rows.map(r=>changed.get(r.pipeId)?.row||r), pipes=baseline.pipes.map(p=>changed.get(p.id)?.pipe||p);
    return compareSelection(baseline,measureMetrics(items,rows,pipes,baseline.blends),suggestions);
  }};
}
export function validateBalancingSelection(data,profile,suggestions) {return createBalancingEvaluator(data,profile).evaluate(suggestions);}
function marginalImpact(prior,next){
  return {gain:next.top5-prior.top5,strategyGain:next.designated-prior.designated,additionalThree:next.top3-prior.top3,differentiation:prior.sharedFive-next.sharedFive,topThreeReduction:prior.sharedThree-next.sharedThree};
}
const meaningful=m=>m.gain>0||m.strategyGain>0||m.additionalThree>0||m.differentiation>0||m.topThreeReduction>0;
export function createBalancingPlan(data,profile,goal) {
  const selectedProfile={...profile,specialization_goal:resolveSpecializationGoal(goal)};
  const report=runReport('blend-coverage',buildReportContext({data,userProfile:selectedProfile}));
  if(report.empty)throw new Error(report.empty);
  const suggestions=[],reviewOnly=[], evaluator=createBalancingEvaluator(data,selectedProfile);
  const pipes=new Map((data.pipes||[]).map(p=>[p.id,p]));
  const preferred=report.tables.find(t=>t.id==='coverage-scenarios')?.rows||[];
  const pool=report.balancingCandidates?.length?report.balancingCandidates:preferred;
  const candidates=rankSpecializationScenarios(pool.filter(s=>s.approvalEligible),selectedProfile.specialization_goal);
  const proposed=(s,p)=>({id:s.id,name:s.name,expected:p.focus||[],next:s.next,reason:s.evidence,cutOnly:false,history:historicalCaution(p,s.next,data),evidenceFit:s.evidenceFit});
  let current=evaluator.baseline;
  // Start with evidence-supported candidates from every pipe, not only the
  // highest scoring (possibly unapprovable) option in each duplicate group.
  for(const s of candidates){
    const p=pipes.get(s.id);if(!p||suggestions.some(x=>x.id===s.id))continue;
    const proposal=proposed(s,p);
    const check=evaluator.evaluate([...suggestions,proposal]);
    if(!check.ok)continue;
    const marginal=marginalImpact(current,check.after);
    if(!meaningful(marginal)||marginal.gain<0||marginal.strategyGain<0||marginal.additionalThree<0)continue;
    suggestions.push({...proposal,impact:marginal});current=check.after;
  }
  for(const s of preferred){
    const p=pipes.get(s.id);if(!p||suggestions.some(x=>x.id===s.id&&same(x.next,s.next)))continue;
    const proposal=proposed(s,p);
    reviewOnly.push({...proposal,reason:(!s.approvalEligible?'Independent evidence verification required. ':'Not included in the checked set of compatible changes. ')+proposal.reason});
  }
  // Cut-specific labels are annotations, not changes to compatibility.
  // Try the goal-ranked alternatives if the first candidate already has a
  // family change or the annotation cannot safely add a new category link.
  for(const role of report.tables.find(t=>t.id==='strategy-role-review')?.rows||[]){
    if(role.dimension!=='Cut'){reviewOnly.push({id:'role:'+role.name,name:role.name,reason:role.summary+'; '+role.review});continue;}
    const options=role.candidateOptions||[{id:role.candidateId,summary:role.summary,physical:role.physical}];
    let found=false;
    for(const option of options){
      const p=pipes.get(option.id);if(!p)continue;
      if(!pipeCatalogProfile(p).diameter||!pipeCatalogProfile(p).depth)continue;
      const index=suggestions.findIndex(s=>s.id===p.id), previous=index>=0?suggestions[index]:null;
      if(previous&&!previous.cutOnly)continue;
      const label=role.category==='Flake family'?'Flake specialist':role.category+' specialist';
      const next=[...(previous?.next||p.focus||[])];if(next.some(v=>order(v)===order(label)))continue;next.push(label);
      const proposal={id:p.id,name:p.name,expected:p.focus||[],next,cutOnly:true,reason:[previous?.reason,role.name+': '+option.summary+'. '+option.physical].filter(Boolean).join(' | '),history:historicalCaution(p,next,data)};
      const candidate=index>=0?suggestions.map((s,i)=>i===index?proposal:s):[...suggestions,proposal];
      const check=evaluator.evaluate(candidate);
      if(!check.ok||check.after.designated<=current.designated)continue;
      if(index>=0)suggestions[index]=proposal;else suggestions.push(proposal);current=check.after;found=true;break;
    }
    if(!found)reviewOnly.push({id:'role:'+role.name,name:role.name,reason:'No additional supported category annotation could be added without changing scores or losing existing representation. '+role.review});
  }
  return {goal:selectedProfile.specialization_goal,profile:selectedProfile,fingerprint:balancingFingerprint(data,selectedProfile),suggestions,reviewOnly,evaluator,impact:suggestions.length?evaluator.evaluate(suggestions):null,baseline:evaluator.baseline,findings:report.insights};
}
