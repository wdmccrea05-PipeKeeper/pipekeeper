import { buildReportContext, runReport } from '@/lib/reports/reportCatalog';
import { buildPairingInsights } from '@/lib/reports/pairingInsightsEngine';
import { analyzePipeCoverage } from '@/lib/reports/collectionStrategy';
import { isCatalogComparisonEligible, compareCatalogBlendRows } from './catalogPairingScope';
import { pipeCatalogProfile, designationKey } from './pipeCatalogProfile';
import { uniqueJournalRecords, summarizeJournalEvidence, pipeJournalGroups, journalEvidenceSentence } from '@/lib/sessionHistory/journalEvidence';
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
  const linked=uniqueJournalRecords(data.smokingLogs||[]).filter(l=>l.pipe_id===pipe.id);
  const journal=summarizeJournalEvidence(linked), bowlHistory=pipeJournalGroups(pipe,linked);
  const observations=journal.conditionCount||journal.residualCount ? 'Recorded condition or residual-aroma observations need review before changing the designation. '+journalEvidenceSentence(journal) : '';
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
  if(!prior.length&&!former.length&&!aromatics.length)return {logs:linked.length,aromatics:0,heavy:0,warning:observations,journal,bowlHistory,aromaticCaution:false,uncertainty:linked.length?'No linked aromatic blend identified; incomplete records cannot rule out prior exposure.':'No linked history; prior exposure is unknown.'};
  return {logs:linked.length,aromatics:aromatics.length,heavy:intense.length,journal,bowlHistory,aromaticCaution:true,warning:(addsNonAromatic?'New family designation may be affected by potential ghosting. ':'Review potential ghosting when interpreting a changed designation. ')+(prior.length?'Recorded aromatic designation: '+prior.join(', ')+'. ':'')+(former.length?'Prior aromatic designation in change history: '+former.join(', ')+'. ':'')+aromatics.length+' linked aromatic history record(s), including '+intense.length+' explicitly high-intensity record(s). Historical exposure does not establish actual residue; verify the record and condition before approval. '+observations,priorLabels:prior,formerLabels:former,uncertainty:'Only existing linked records are counted.'};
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
  return {baseline:summarize(baseline),evaluate(suggestions,{explain=false}={}){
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
    const after=measureMetrics(items,rows,pipes,baseline.blends), checked=compareSelection(baseline,after,suggestions);
    return explain?{...checked,explanation:explainBalancingComparison(baseline,after,suggestions,checked,data)}:checked;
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
  const candidates=rankSpecializationScenarios(pool.filter(s=>s.approvalEligible||s.verificationEligible),selectedProfile.specialization_goal);
  const proposed=(s,p)=>({id:s.id,name:s.name,expected:p.focus||[],next:s.next,reason:s.evidence,cutOnly:false,history:historicalCaution(p,s.next,data),evidenceFit:s.evidenceFit, family:s.family, familyLogs:s.logs, familyJournal:s.familyJournal, relevantBlendNames:s.relevantBlendNames||[], approvalEligible:s.approvalEligible,verificationRequired:!s.approvalEligible&&s.verificationEligible});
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
    if(s.verificationEligible&&!s.approvalEligible&&selectedProfile.specialization_goal==="coverage"&&marginal.gain<=0)continue;
    if(s.verificationEligible&&!s.approvalEligible&&selectedProfile.specialization_goal==="differentiation"&&marginal.differentiation+marginal.topThreeReduction<=0)continue;
    suggestions.push({...proposal,impact:marginal});current=check.after;
  }
  for(const s of preferred){
    const p=pipes.get(s.id);if(!p||suggestions.some(x=>x.id===s.id&&same(x.next,s.next)))continue;
    const proposal=proposed(s,p);
    reviewOnly.push({...proposal,reviewStatus:!s.approvalEligible?"evidence":"not-selected",reason:(!s.approvalEligible?'Independent evidence verification required. ':'Not included in the checked set of compatible changes. ')+proposal.reason});
  }
  // Cut-specific labels are annotations, not changes to compatibility.
  // Try the goal-ranked alternatives if the first candidate already has a
  // family change or the annotation cannot safely add a new category link.
  for(const role of report.tables.find(t=>t.id==='strategy-role-review')?.rows||[]){
    if(role.dimension!=='Cut'){reviewOnly.push({id:'role:'+role.name,name:role.name,role,reviewStatus:'family-gap',reason:role.summary+'; '+role.review});continue;}
    const options=role.candidateOptions||[{id:role.candidateId,summary:role.summary,physical:role.physical}];
    let found=false;
    for(const option of options){
      const p=pipes.get(option.id);if(!p)continue;
      if(!pipeCatalogProfile(p).diameter||!pipeCatalogProfile(p).depth)continue;
      const index=suggestions.findIndex(s=>s.id===p.id), previous=index>=0?suggestions[index]:null;
      if(previous&&!previous.cutOnly)continue;
      const label=role.category==='Flake family'?'Flake specialist':role.category+' specialist';
      const next=[...(previous?.next||p.focus||[])];if(next.some(v=>order(v)===order(label)))continue;next.push(label);
      const proposal={id:p.id,name:p.name,expected:p.focus||[],next,cutOnly:true,annotations:[...(previous?.annotations||[]),{label,category:role.category,compatibleCount:option.compatibleCount,categoryCount:option.categoryCount,gain:option.gain}],reason:[previous?.reason,role.name+': '+option.summary+'. '+option.physical].filter(Boolean).join(' | '),history:historicalCaution(p,next,data)};
      const candidate=index>=0?suggestions.map((s,i)=>i===index?proposal:s):[...suggestions,proposal];
      const check=evaluator.evaluate(candidate);
      if(!check.ok||check.after.designated<=current.designated)continue;
      if(index>=0)suggestions[index]=proposal;else suggestions.push(proposal);current=check.after;found=true;break;
    }
    if(!found)reviewOnly.push({id:'role:'+role.name,name:role.name,role,reviewStatus:'cut-gap',reason:'No additional supported category annotation could be added without changing scores or losing existing representation. '+role.review});
  }
  return {goal:selectedProfile.specialization_goal,profile:selectedProfile,fingerprint:balancingFingerprint(data,selectedProfile),suggestions,reviewOnly,evaluator,impact:suggestions.length?evaluator.evaluate(suggestions):null,baseline:evaluator.baseline,findings:report.insights};
}

const listText=values=>values.length?values.join(', '):'none';
const labelNames=p=>currentSpecializations(p||{});
const keys=labels=>new Set(labels.map(designationKey));
const common=(a,b)=>a.filter(v=>b.includes(v));
const diff=(a,b)=>a.filter(v=>!b.includes(v));
const matches=(row,n)=>row?.matches.slice(0,n).map(m=>m.blendId)||[];
const plural=(n,s)=>n+' '+(n===1?s:s.endsWith('entry')?s.slice(0,-1)+'ies':s+'s');
function physicalSentence(p){
  const profile=pipeCatalogProfile(p);
  const identity=[p?.bowl_material,p?.shape].filter(v=>v&&!/^(unknown|other|none)$/i.test(v)).join(' ');
  const chamber=profile.diameter&&profile.depth?'The recorded chamber is '+profile.diameter+' mm wide and '+profile.depth+' mm deep.': 'The internal chamber measurements are incomplete or need verification.';
  return (identity?'The catalog describes this as a '+identity+' pipe. ':'')+chamber;
}
export function describeCollectionImpact(before,after,total,checked=true){
  const coverage=after.top5-before.top5;
  const concentration=after.concentration-before.concentration;
  const repeatDelta=after.sharedFive-before.sharedFive;
  return [
    'Currently, '+before.top5+' of '+total+' eligible blend records appear in at least one pipe’s top five. '+(coverage===0?'That number would stay the same.': 'The proposed state would '+(coverage>0?'increase':'decrease')+' it to '+after.top5+'.'),
    before.concentration==null||after.concentration==null?'There is not enough information to compare repeated top-three entries.': 'The six most repeated blend records account for '+before.concentration+'% of top-three entries today. '+(concentration===0?'That would not change.':'That would '+(concentration<0?'fall':'rise')+' to '+after.concentration+'%.'),
    (repeatDelta===0?'The amount of overlap between pairs of top-five lists would stay the same.':'Across all pairs of pipes, the number of shared top-five entries would '+(repeatDelta<0?'decrease':'increase')+' by '+Math.abs(repeatDelta)+'.'),
    'There '+(before.identicalThree===1?'is ':'are ')+plural(before.identicalThree,'group')+' of pipes with identical top-three lists. The proposed state would have '+after.identicalThree+'.',
    'The number of blend records with a compatible pipe would be '+after.covered+' (currently '+before.covered+'), and the number with a strong modeled fit would be '+after.strong+' (currently '+before.strong+').',
    'Family and cut label-to-blend links would '+(after.designated===before.designated?'stay at '+before.designated:'change from '+before.designated+' to '+after.designated)+'. These are category links, not additional blends or better scores.',
    checked?'The comparison preserves previously represented top-five, compatible, strong, and category-linked blend records.':'This option has not passed all of the collection safeguards and is not ready to save.'
  ];
}
export function explainBalancingComparison(before,after,suggestions,checked,data={}){
  const names=new Map(before.blends.map(b=>[b.id,b.name||b.id]));
  const show=ids=>listText(ids.map(id=>names.get(id)||id));
  const oldRows=new Map(before.rows.map(r=>[r.pipeId,r])),newRows=new Map(after.rows.map(r=>[r.pipeId,r]));
  const selected=new Set(suggestions.map(s=>s.id)), newPipes=new Map(after.pipes.map(p=>[p.id,p]));
  const cards=suggestions.map(s=>{
    const p=before.pipes.find(p=>p.id===s.id), current=labelNames(p), proposed=s.next;
    const added=proposed.filter(v=>!keys(current).has(designationKey(v))), removed=current.filter(v=>!keys(proposed).has(designationKey(v)));
    const original=oldRows.get(s.id), replacement=newRows.get(s.id), oldTop=matches(original,5), newTop=matches(replacement,5);
    const oldThree=matches(original,3), newThree=matches(replacement,3);
    const why=[physicalSentence(p)];
    if(s.cutOnly){
      for(const a of s.annotations||[])why.push('The collection has '+(a.categoryCount!=null?plural(a.categoryCount,'blend record'):'recorded blends')+' with the cut label '+a.category+'. '+(a.compatibleCount!=null?'This pipe has a modeled catalog fit for '+a.compatibleCount+' of them. ':'')+(a.gain!=null?'The label was considered because '+plural(a.gain,'record')+' lacked that category link in the comparison at the time.':'The label describes a recorded cut category.'));
      why.push('These are extra catalog labels, not a change in the existing blend family designations.');
    }else{
      why.push(s.familyLogs>0?'There '+(s.familyLogs===1?'is ':'are ')+plural(s.familyLogs,'linked history record')+' for '+(s.family||listText(added))+' on this pipe. That supports reviewing the label.':'There is no linked history supporting the proposed family label. Physical and blend records support a comparison only, not a confirmed designation.');
      if(s.familyJournal?.logs)why.push('Proposed family history: '+journalEvidenceSentence(s.familyJournal));
      if(s.relevantBlendNames?.length)why.push('The blend records supporting this comparison include '+listText(s.relevantBlendNames)+'.');
    }
    const impact=[s.cutOnly?'The pipe’s modeled scores and rankings are unchanged.':'The model recalculates this pipe’s rankings using the proposed family label.'];
    if(!s.cutOnly){
      impact.push('Its current top five are '+show(oldTop)+'. With the proposed label, they would be '+show(newTop)+'.');
      if(diff(newTop,oldTop).length||diff(oldTop,newTop).length)impact.push('Entering its top five: '+show(diff(newTop,oldTop))+'. Leaving its top five: '+show(diff(oldTop,newTop))+'.');
      if(!same(oldThree,newThree))impact.push('Its top three would change from '+show(oldThree)+' to '+show(newThree)+'.');
    }
    const peers=[];
    for(const peer of before.pipes){
      if(peer.id===s.id)continue;
      const oldPeer=oldRows.get(peer.id), newPeer=newRows.get(peer.id);
      const oldLabels=labelNames(peer), nextLabels=labelNames(newPipes.get(peer.id));
      const retains=removed.filter(v=>keys(nextLabels).has(designationKey(v))), sharedOld=common(oldTop,matches(oldPeer,5)),sharedNew=common(newTop,matches(newPeer,5));
      const before3=common(oldThree,matches(oldPeer,3)),after3=common(newThree,matches(newPeer,3));
      const labelsOverlap=added.filter(v=>keys(nextLabels).has(designationKey(v)));
      if(!retains.length&&!labelsOverlap.length&&sharedOld.length<4&&same(sharedOld.slice().sort(),sharedNew.slice().sort())&&same(before3.slice().sort(),after3.slice().sort()))continue;
      if(s.cutOnly&&!labelsOverlap.length&&!retains.length)continue;
      let reason=selected.has(peer.id)?'This pipe has its own selected change; its proposed labels are '+listText(nextLabels)+'.':'This pipe keeps its saved labels ('+listText(oldLabels)+'). Its own rankings are unchanged, and no separate change to this record was selected.';
      if(retains.length){
        const pp=pipeCatalogProfile(peer), sp=pipeCatalogProfile(p);
        if(pp.diameter&&pp.depth&&sp.diameter&&sp.depth&&(pp.diameter!==sp.diameter||pp.depth!==sp.depth))reason+=' Its recorded chamber is '+pp.diameter+' mm wide and '+pp.depth+' mm deep, compared with '+sp.diameter+' mm by '+sp.depth+' mm for '+s.name+'.';
        const retainedKeys=keys(retains), matchingIds=new Set(before.blends.filter(b=>[b.blend_type,b.blend_family].some(v=>retainedKeys.has(designationKey(v)))).map(b=>b.id));
        const history=uniqueJournalRecords(data.smokingLogs||[]).filter(l=>l.pipe_id===peer.id&&matchingIds.has(l.blend_id)).length;
        reason+=' It still carries '+listText(retains)+', which '+s.name+' would remove.'+(history?' Its own history contains '+plural(history,'linked record')+' in the retained category.':' No linked history for that retained category was found.')+' Existing collection coverage is checked separately.';
      }
      if(labelsOverlap.length)reason+=' It also carries '+listText(labelsOverlap)+'.';
      if(!s.cutOnly)reason+=' The two pipes share '+sharedOld.length+' of their current top-five entries and would share '+sharedNew.length+' afterward.'+(sharedOld.length===sharedNew.length&&same(sharedOld.slice().sort(),sharedNew.slice().sort())?' The shared list stays the same.':' Shared entries afterward: '+show(sharedNew)+'.');
      peers.push({id:peer.id,name:peer.name,reason});
    }
    return {id:s.id,current:'The saved specialization is '+listText(current)+'.',proposed:'The proposed specialization is '+listText(proposed)+'. '+(added.length?'Add '+listText(added)+'. ':'')+(removed.length?'Remove '+listText(removed)+'.':'No existing category labels are removed.'),why,impact,peers,peerSummary:peers.length?'These are the other pipe records with related labels or overlapping rankings. A retained label is not proof that it is the best possible label.':'No related pipe record needs a label or ranking change for this comparison.',history:plainHistory(s.history),status:checked.ok?'The comparison preserves existing collection coverage.':checked.reason};
  });
  return {cards,overall:describeCollectionImpact(summarize(before),summarize(after),before.blends.length,checked.ok)};
}
function plainHistory(h){
  if(!h)return '';
  if(!h.logs&&!h.warning)return 'No linked history is available for this pipe, so its prior condition is unknown.';
  const lines=[];
  if(h.journal?.logs)lines.push(journalEvidenceSentence(h.journal,{includeNotes:true}));
  if(h.bowlHistory?.length&&(h.bowlHistory.length>1||h.bowlHistory.some(b=>b.variantId||b.scope.startsWith('Bowl unspecified'))))lines.push('Bowl-specific documentation: '+h.bowlHistory.map(b=>b.scope+' ('+plural(b.logs,'entry')+')').join('; ')+'. An unspecified bowl cannot establish the condition of an individual bowl.');
  if(h.aromaticCaution)lines.push('The records include '+plural(h.aromatics,'aromatic history entry')+' ('+h.heavy+' explicitly high-intensity). '+((h.priorLabels?.length||h.formerLabels?.length)?'Current or former aromatic labels: '+listText([...new Set([...(h.priorLabels||[]),...(h.formerLabels||[])])])+'. ':'')+'Residual aroma (ghosting) may affect how this classification is interpreted. The history does not prove residue is present; check the recorded condition before approving.');
  else lines.push('No linked aromatic record or prior aromatic label was identified; incomplete history cannot rule out prior exposure.');
  if(h.warning&&!h.aromaticCaution)lines.push('Acknowledge the recorded condition observations before approving. A recorded note is not proof of residue.');
  return lines.join(' ');
}
export function describeRoleReview(role){
  if(!role)return [];
  const subject=role.category+' '+role.dimension.toLowerCase()+' category';
  return ['The collection has '+plural(role.blends,'blend record')+' in the '+subject+'. Currently '+role.designatedCoverage+' have a matching designation on a compatible pipe.',role.candidateId?role.candidate+' is a catalog comparison candidate, but no change has been selected for this category. Its modeled fit covers '+String(role.coverage).replace('/',' of ')+' records in the category.':'No candidate has enough verified evidence for a proposed change.',role.dimension==='Family'?'A different family designation could affect rankings. This category review alone does not establish which label should change.':'A cut label would describe the existing record without changing its scores. No additional verified annotation was selected.','No labels or rankings change unless an approved proposal is saved.'];
}
