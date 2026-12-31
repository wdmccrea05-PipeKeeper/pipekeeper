import { buildReportContext, runReport } from '@/lib/reports/reportCatalog';
import { buildPairingInsights } from '@/lib/reports/pairingInsightsEngine';
import { analyzePipeCoverage } from '@/lib/reports/collectionStrategy';
import { isCatalogComparisonEligible, compareCatalogBlendRows } from './catalogPairingScope';
import { pipeCatalogProfile } from './pipeCatalogProfile';
import { currentSpecializations } from './specialization';
import { resolveSpecializationGoal } from './specializationGoals';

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
  const raw=new Map([...(data.pipes||[]),...(data.blends||[])].map(r=>[r.id,r]));
  const items=ctx.items.filter(i=>['pipe','tobacco'].includes(i.module)&&raw.has(i.id)&&(i.module==='pipe'||i.quantity>0)&&isCatalogComparisonEligible(raw.get(i.id))).map(i=>({...i,raw:raw.get(i.id),specialization:currentSpecializations(raw.get(i.id))}));
  const pipes=items.filter(i=>i.module==='pipe').map(i=>i.raw), blends=items.filter(i=>i.module==='tobacco').map(i=>i.raw);
  const pair=buildPairingInsights({pipes,blends,userProfile:profile,smokingLogs:data.smokingLogs||[],blendsPerPipe:Math.max(blends.length,1)});
  const rows=pair.pipeRows.map(r=>({...r,matches:[...r.matches].sort(compareCatalogBlendRows)}));
  const full=pipes.length>0&&blends.length>0&&rows.length===pipes.length&&rows.every(r=>new Set(r.matches.map(m=>m.blendId)).size===blends.length&&r.matches.every(m=>Number.isFinite(m.score)&&Number.isFinite(m.confidence)));
  const strategy=analyzePipeCoverage(items,{pairingChart:rows},{complete:full});
  const top=n=>new Set(rows.flatMap(r=>r.matches.slice(0,n).map(m=>m.blendId)));
  return {full,top3:top(3),top5:top(5),covered:new Set(strategy.coverage.filter(b=>b.status==='Covered').map(b=>b.id)),strong:new Set(strategy.coverage.filter(b=>b.strongCount>0).map(b=>b.id)),lanes:new Map(strategy.lanes.map(l=>[l.dimension+':'+l.key,l.designatedCoverage])),rows};
}
const lost=(before,after)=>[...before].some(id=>!after.has(id));
const rowScores=m=>new Map(m.rows.flatMap(r=>r.matches.map(x=>[r.pipeId+':'+x.blendId,x.score])));
export function validateBalancingSelection(data,profile,suggestions) {
  if(!suggestions.length)return {ok:false,reason:'No changes selected.'};
  const byId=new Map(suggestions.map(s=>[s.id,s]));
  if(byId.size!==suggestions.length)return {ok:false,reason:'More than one change targets the same pipe.'};
  for(const s of suggestions){const p=(data.pipes||[]).find(p=>p.id===s.id);if(!p||!isCatalogComparisonEligible(p)||!same(p.focus||[],s.expected)||!s.next?.length)return {ok:false,reason:'A pipe designation has changed or is no longer eligible. Regenerate suggestions.'};}
  const before=metrics(data,profile);
  const after=metrics({...data,pipes:data.pipes.map(p=>byId.has(p.id)?{...p,focus:byId.get(p.id).next}:p)},profile);
  if(!before.full||!after.full)return {ok:false,reason:'Complete evidence is not available.'};
  if(lost(before.covered,after.covered)||lost(before.strong,after.strong)||lost(before.top5,after.top5)||[...before.lanes].some(([k,v])=>(after.lanes.get(k)||0)<v))return {ok:false,reason:'This selection would lose existing modeled functional, strong, top-five or designated category coverage.'};
  const cutOnly=suggestions.filter(s=>s.cutOnly);
  const oldScores=rowScores(before),newScores=rowScores(after);
  if(cutOnly.some(s=>[...oldScores].some(([k,v])=>k.startsWith(s.id+':')&&newScores.get(k)!==v)))return {ok:false,reason:'A cut annotation unexpectedly changes canonical scores; retain it as a review note.'};
  return {ok:true,before:{top3:before.top3.size,top5:before.top5.size,covered:before.covered.size,strong:before.strong.size,designated:[...before.lanes.values()].reduce((a,b)=>a+b,0)},after:{top3:after.top3.size,top5:after.top5.size,covered:after.covered.size,strong:after.strong.size,designated:[...after.lanes.values()].reduce((a,b)=>a+b,0)}};
}
export function createBalancingPlan(data,profile,goal) {
  const selectedProfile={...profile,specialization_goal:resolveSpecializationGoal(goal)};
  const report=runReport('blend-coverage',buildReportContext({data,userProfile:selectedProfile}));
  if(report.empty)throw new Error(report.empty);
  const suggestions=[],reviewOnly=[];
  const pipes=new Map((data.pipes||[]).map(p=>[p.id,p]));
  for(const s of report.tables.find(t=>t.id==='coverage-scenarios')?.rows||[]){
    const p=pipes.get(s.id);if(!p)continue;
    const proposal={id:s.id,name:s.name,expected:p.focus||[],next:s.next,reason:s.evidence,cutOnly:false,history:historicalCaution(p,s.next,data)};
    if(!s.approvalEligible){reviewOnly.push({...proposal,reason:'Independent evidence verification required. '+proposal.reason});continue;}
    const check=validateBalancingSelection(data,selectedProfile,[...suggestions,proposal]);
    if(check.ok)suggestions.push(proposal);else reviewOnly.push({...proposal,reason:check.reason+' '+proposal.reason});
  }
  // A cut-specific catalog annotation is optional. Only recorded compatible category
  // evidence and measured chambers qualify, and the actual scorer must remain invariant.
  for(const role of report.tables.find(t=>t.id==='strategy-role-review')?.rows||[]){
    const p=pipes.get(role.candidateId);
    if(role.dimension!=='Cut'||!p){reviewOnly.push({id:'role:'+role.name,name:role.name,reason:role.summary+'; '+role.review});continue;}
    if(!pipeCatalogProfile(p).diameter||!pipeCatalogProfile(p).depth){reviewOnly.push({id:'role:'+role.name,name:role.name,reason:'Verify measured chamber evidence. '+role.review});continue;}
    const label=role.category==='Flake family'?'Flake specialist':role.category+' specialist';
    const index=suggestions.findIndex(s=>s.id===p.id);
    const previous=index>=0?suggestions[index]:null;
    const next=[...(previous?.next||p.focus||[])];
    if(next.some(v=>order(v)===order(label)))continue;
    next.push(label);
    // Do not mix a scoring-changing family proposal and a score-neutral cut annotation in one card.
    if(previous&&!previous.cutOnly){reviewOnly.push({id:'role:'+role.name,name:role.name,reason:'Review separately after the existing family proposal. '+role.review});continue;}
    const proposal={id:p.id,name:p.name,expected:p.focus||[],next,cutOnly:true,reason:[previous?.reason,role.name+': '+role.summary+'. '+role.physical].filter(Boolean).join(' | '),history:historicalCaution(p,next,data)};
    const candidate=index>=0?suggestions.map((s,i)=>i===index?proposal:s):[...suggestions,proposal];
    const check=validateBalancingSelection(data,selectedProfile,candidate);
    if(check.ok){if(index>=0)suggestions[index]=proposal;else suggestions.push(proposal);}else reviewOnly.push({id:'role:'+role.name,name:role.name,reason:check.reason+' '+role.review});
  }
  return {goal:selectedProfile.specialization_goal,profile:selectedProfile,fingerprint:balancingFingerprint(data,selectedProfile),suggestions,reviewOnly,impact:suggestions.length?validateBalancingSelection(data,selectedProfile,suggestions):null,findings:report.insights};
}
