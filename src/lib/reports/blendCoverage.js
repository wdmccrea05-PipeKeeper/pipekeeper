/** Blend-first catalog coverage. Existing scores remain unchanged; historical
 * frequency is descriptive, never a ranking weight in this report. */
import { compareCatalogScores, compareCatalogBlendRows, isCatalogComparisonEligible } from "@/lib/collection/catalogPairingScope";
import { catalogDesignations, designationKey, pipeCatalogProfile, compareCatalogProfiles } from '@/lib/collection/pipeCatalogProfile';
import { reviewCatalogEvidence } from '@/lib/collection/catalogEvidenceReview';
import { uniqueJournalRecords, summarizeJournalEvidence, pipeJournalGroups, journalEvidenceSentence } from '@/lib/sessionHistory/journalEvidence';
import { recordedBlendCharacteristics } from '@/lib/collection/pipeCatalogPreferences';
import { SPECIALIZATION_GOALS, resolveSpecializationGoal, specializationGoalLabel, rankSpecializationScenarios } from '@/lib/collection/specializationGoals';
import { analyzePipeCoverage, strategyDesignationTable, STRATEGY_THRESHOLDS } from './collectionStrategy';
import { buildPairingInsights } from './pairingInsightsEngine';

export const BLEND_COVERAGE_INTENT = /\b(?:blend|tobacco|cellar) (?:coverage|representation)|\bcollection coverage\b|\b(?:ranking concentration|repeated (?:blend|ranking|top three|top five))\b|\b(?:underused|underrepresented|overlooked|forgotten|unrepresented|neglected) (?:tobacco )?blends?\b|\b(?:top\s*(?:3|three|5|five)|top five|top three)\b.*\b(?:pipes?|blends?|pairings?)\b|\b(?:pipes?|blends?)\b.*\btop\s*(?:3|three|5|five)\b|\b(?:each|every|all) (?:of my |my )?(?:tobacco )?blends?\b.*\b(?:pipe|pair|coverage|match)\w*\b|\b(?:best|highest) (?:modeled )?pipe\b.*\b(?:each|every|all)\b.*\bblends?\b/i;
export function isBlendCoverageRequest(text) {
  const t=String(text||'');
  return BLEND_COVERAGE_INTENT.test(t) && !/^(?:please\s+)?(?:delete|merge|set|update|change|assign)\b/i.test(t) && !/\b(?:buy|purchase|order|restock|retailer)\b/i.test(t);
}
const key = v => designationKey(v);
const valid = v=>v!=null && !/^(?:|unknown|other|none|unclassified|not recorded|n\/a)$/i.test(String(v).trim());
const col=(key,label,format)=>({key,label,...(format?{format,align:'right'}:{})});
const compare=(a,b)=>compareCatalogScores(a,b)||String(a.pipeName).localeCompare(String(b.pipeName))||String(a.pipeId).localeCompare(String(b.pipeId));
const signature = (row,n=5)=>row.matches.slice(0,n).map(m=>String(m.blendId)).sort().join('|');
const topSet = (rows,n=5)=>new Set(rows.flatMap(p=>p.matches.slice(0,n).map(m=>m.blendId)));
const aromatic = v=>/\baromatics?\b/i.test(String(v))&&!/\bnon[- ]aromatic\b/i.test(String(v));
const nonAromatic = v=>/\bnon[- ]aromatic\b/i.test(String(v));
const safe = (labels,candidate)=>!((labels.some(nonAromatic)&&aromatic(candidate))||(labels.some(aromatic)&&!aromatic(candidate)));
const eligible = isCatalogComparisonEligible;
const normalizeRows = rows=>rows.map(r=>({...r,matches:[...(r.matches||[])].filter(m=>m.blendId!=null&&Number.isFinite(m.score)).sort(compareCatalogBlendRows)}));
export function analyzeBlendCoverage(ctx) {
  const blends=(ctx.items||[]).filter(i=>i.module==='tobacco');
  const rawBlends=new Map((ctx.data?.blends||[]).map(b=>[b.id,b]));
  const rawPipes=new Map((ctx.data?.pipes||[]).map(p=>[p.id,p]));
  const inScopePipes=new Set((ctx.items||[]).filter(i=>i.module==='pipe').map(i=>i.id));
  const inScopeBlends=new Set(blends.map(b=>b.id));
  if(ctx.data?.isError||ctx.data?.isLoading)return {empty:'Full collection data is not available for a reliable coverage assessment.'};
  if(!blends.length)return {empty:'No blend records match the current filters.'};
  const eligibleBlendIds=new Set(blends.filter(b=>b.quantity>0&&eligible(rawBlends.get(b.id)||{})).map(b=>b.id));
  const eligiblePipeIds=new Set([...inScopePipes].filter(id=>eligible(rawPipes.get(id)||{})));
  const matrix=normalizeRows(ctx.pairing?.pairingChart||[]).filter(p=>inScopePipes.has(p.pipeId)&&eligible(rawPipes.get(p.pipeId)||{})).map(p=>({...p,matches:p.matches.filter(m=>eligibleBlendIds.has(m.blendId))}));
  const assessed=matrix.filter(p=>p.matches.length);
  const complete=eligibleBlendIds.size===0||(eligiblePipeIds.size===assessed.length&&new Set(assessed.map(p=>p.pipeId)).size===eligiblePipeIds.size&&assessed.every(p=>new Set(p.matches.map(m=>m.blendId)).size===eligibleBlendIds.size));
  const logged=new Map(), pairLog=new Map(), journal=uniqueJournalRecords(ctx.sources?.smokingLogs||[]);
  for(const log of journal){
    if(!inScopeBlends.has(log.blend_id))continue;
    const a=logged.get(log.blend_id)||{count:0,last:null,pipes:new Map()};
    a.count++; const date=String(log.date||log.created_date||''); if(date&&(!a.last||date>a.last))a.last=date;
    if(inScopePipes.has(log.pipe_id)){a.pipes.set(log.pipe_id,(a.pipes.get(log.pipe_id)||0)+1);const k=log.pipe_id+':'+log.blend_id;pairLog.set(k,(pairLog.get(k)||0)+1);}
    logged.set(log.blend_id,a);
  }
  const evidenceRecords=reviewCatalogEvidence([...rawPipes.values()].filter(p=>inScopePipes.has(p.id)),[...rawBlends.values()].filter(b=>inScopeBlends.has(b.id)));
  const flaggedRecords=evidenceRecords.filter(r=>r.issueCount||r.missingCount);
  const conflictingPipeIds=new Set(evidenceRecords.filter(r=>r.module==='pipe'&&r.materialConflict&&eligiblePipeIds.has(r.id)).map(r=>r.id));
  const conflictingBlendIds=new Set(evidenceRecords.filter(r=>r.module==='tobacco'&&r.materialConflict&&eligibleBlendIds.has(r.id)).map(r=>r.id));
  const rows=blends.map(blend=>{
    const raw=rawBlends.get(blend.id)||{};
    const matches=assessed.flatMap(p=>{
      const rank=p.matches.findIndex(m=>m.blendId===blend.id);
      if(rank<0)return [];
      const m=p.matches[rank]; const cutoff=p.matches[Math.min(4,p.matches.length-1)]?.score;
      return [{...m,pipeId:p.pipeId,pipeName:m.variantTies?.length?m.variantTies.join('; '):p.name,rank:rank+1,cutoff,margin:cutoff-m.score}];
    }).sort(compare);
    const top=matches.filter(m=>m.rank<=5), topThree=matches.filter(m=>m.rank<=3).length, best=matches[0], tied=best?matches.filter(m=>m.score===best.score):[], h=logged.get(blend.id);
    const historical=[...(h?.pipes||[])].sort((a,b)=>b[1]-a[1]||String(a[0]).localeCompare(String(b[0]))).map(([id,count])=>(rawPipes.get(id)?.name||'Recorded pipe')+' ('+count+')').join('; ');
    const partial=best&&new Set(matches.map(m=>m.pipeId)).size!==eligiblePipeIds.size;
    const gapMargin=best?Math.round(Math.max(0,Math.min(...matches.map(m=>m.margin)))*10)/10:null;
    const category=partial?"Partial matrix":!best?'Not evaluated':!top.length?'Outside top five':top.length===1?'Single-pipe representation':'Multiple-pipe representation';
    const lastMs=Date.parse(h?.last||"");
    const age=Number.isFinite(lastMs)?Math.max(0,Math.floor((new Date(ctx.generatedAt||Date.now()).getTime()-lastMs)/86400000)):null;
    const historyCategory=!h?.count?"No linked history":age!=null&&age>90?"No linked record in last 90 days":age==null?"History date unavailable":"Linked within last 90 days";
    const bestProfile=best?pipeCatalogProfile(rawPipes.get(best.pipeId)||{}):null;
    const breakdown=best?.componentScores||{};
    const evidenceFields=best?.confidenceDetails;
    const leadingConflict=best&&tied.some(m=>conflictingPipeIds.has(m.pipeId));
    const evidenceStatus=!best?'Not evaluated':leadingConflict||conflictingBlendIds.has(blend.id)?'Provisional — verify leading record evidence':conflictingPipeIds.size?'Provisional — comparison includes unverified pipe records':'No conflicting measurements or flags established in evaluated scope';
    const evidenceQuality=best?[(best.confidence==null?'Confidence unavailable':Math.round(best.confidence*100)+'% recorded-data confidence'),typeof best.tier==='string'?'Tier: '+best.tier.replaceAll('_',' ').toLowerCase():null,best.personalFit!=null?'Explicit preference component: '+best.personalFit:null,evidenceFields?.geometrySource?'Geometry source: '+evidenceFields.geometrySource:null,evidenceFields?.missingFields?.length?'Unavailable: '+evidenceFields.missingFields.join(', '):null,evidenceFields?.inferredFields?.length?'Inferred: '+evidenceFields.inferredFields.join(', '):null].filter(Boolean).join('; '):'Not evaluated';
    const secondary=valid(raw.blend_family)&&key(raw.blend_family)!==key(raw.blend_type)?'Recorded family: '+raw.blend_family:valid(raw.cut)?'Secondary cut classification: '+raw.cut:'Verify recorded family and cut';
    const explanation=partial?'Only '+matches.length+' of '+eligiblePipeIds.size+' eligible pipes evaluated; highest observed model score is provisional.':!best?((raw.ai_excluded||raw.scope==='collector_only')?'Excluded by collector':!eligible(raw)?'Inactive or excluded catalog record':!(blend.quantity>0)?'No positive recorded inventory':'No eligible modeled relationship') : !top.length ? (matches.some(m=>Math.abs(m.margin)<0.00001)?'Tied with a top-five cutoff; secondary technical evidence, confidence and stable ordering resolve the displayed top-five list.':'All modeled positions are below five; best listed rank '+Math.min(...matches.map(m=>m.rank))+'.') : 'Appears in '+top.length+' of '+assessed.length+' evaluated pipe lists.';
    return {...blend,name:blend.name,category,secondary,topThree,topFive:top.length,rank:best?Math.min(...matches.map(m=>m.rank)):null,score:best?.score??null,confidence:best?.confidence??null,gapMargin,evidenceQuality,evidenceStatus,
      bestPipe:tied.map(m=>m.pipeName).join('; ')||'Not evaluated',bestPipeIds:tied.map(m=>m.pipeId),historical:historical||'No linked in-scope pipe history',logCount:h?.count||0,lastLog:h?.last||null,
      historyCategory,daysSince:age,pipeProfile:best?.variantProfile||bestProfile?.description||'Not evaluated',scoreBreakdown:Object.entries(breakdown).map(([name,value])=>name.replace(/([A-Z])/g,' $1')+' '+Number(value).toFixed(1)).join('; ')||'Not available',characteristics:recordedBlendCharacteristics(raw).join('; ')||'Not recorded',
      evidence:best?('Highest modeled score '+best.score.toFixed(1)+'/10; '+(tied.length>1?'ties retained; ':'')+'geometry and classification from existing model; '+explanation):explanation};
  }).sort((a,b)=>(a.score==null)-(b.score==null)||a.topFive-b.topFive||a.name.localeCompare(b.name));
  const duplicates=new Map();
  for(const p of assessed.filter(r=>r.matches.length>=5)){
    const k=signature(p); if(!duplicates.has(k))duplicates.set(k,[]);duplicates.get(k).push(p);
  }
  const duplicateGroups=complete?[...duplicates.values()].filter(g=>g.length>1):[];
  const baseline=topSet(assessed), baselineThree=topSet(assessed,3);
  const shortGroups=new Map();
  for(const p of assessed.filter(r=>r.matches.length>=3)){const k=signature(p,3);if(!shortGroups.has(k))shortGroups.set(k,[]);shortGroups.get(k).push(p);}
  const repeatedThree=complete?[...shortGroups.values()].filter(g=>g.length>1):[];
  const exactIds=new Set(duplicateGroups.flatMap(g=>g.map(p=>p.pipeId)));
  const shortOnly=repeatedThree.map(g=>g.filter(p=>!exactIds.has(p.pipeId))).filter(g=>g.length>1);
  const groupedIds=new Set([...duplicateGroups,...shortOnly].flatMap(g=>g.map(p=>p.pipeId)));
  const scenarioGroups=[...duplicateGroups,...shortOnly,...assessed.filter(p=>!groupedIds.has(p.pipeId)).map(p=>[p])];
  const scenarioBaselineVerified=complete&&assessed.every(p=>p.matches.every(m=>Number.isFinite(m.confidence)));
  const gapIds=new Set(rows.filter(r=>r.category==='Outside top five').map(r=>r.id));
  const eligibleBlends=blends.filter(b=>rows.some(r=>r.id===b.id&&r.score!=null)).map(b=>rawBlends.get(b.id)).filter(Boolean);
  const gapFamilies=new Set(eligibleBlends.filter(b=>gapIds.has(b.id)||!baselineThree.has(b.id)).flatMap(b=>[b.blend_type,b.blend_family]).filter(valid).map(key));
  const goal=resolveSpecializationGoal(ctx.userProfile?.specialization_goal);
  const strategyItems=(ctx.items||[]).filter(i=>i.module==='pipe'||i.module==='tobacco').map(i=>({...i,raw:(i.module==='pipe'?rawPipes:rawBlends).get(i.id)})).filter(i=>i.raw&&(i.module==='pipe'||i.quantity>0)&&eligible(i.raw));
  const strategy=analyzePipeCoverage(strategyItems,{pairingChart:assessed},{complete:scenarioBaselineVerified});
  const roleTable=strategyDesignationTable(strategy,{goal,userProfile:ctx.userProfile,complete:scenarioBaselineVerified,conflictingPipeIds,conflictingBlendIds});
  const strategyFamilies=new Map(strategy.lanes.filter(l=>l.dimension==='Family'&&['Specialization gap','Designation mismatch'].includes(l.status)).map(l=>[l.key,l]));
  const reliableCompatible=m=>Number.isFinite(m?.score)&&m.score>=STRATEGY_THRESHOLDS.compatible&&m.confidence>=STRATEGY_THRESHOLDS.confidence;
  const compatibleSet=topRows=>new Set(topRows.flatMap(p=>p.matches.filter(reliableCompatible).map(m=>m.blendId)));
  const functionalBaseline=compatibleSet(assessed);
  const scenarios=[], candidatePool=[], goalAlternatives=[], scenarioDiagnostics=new Map(), pipeDiagnostics=new Map();
  // Compare only recorded blend classifications and documented evidence. Never invent a
  // designation, remove a named-blend/custom label, or violate an aromatic constraint.
  for(const g of (scenarioBaselineVerified?scenarioGroups:[])){
    const candidates=[];
    for(const p of g){
      const diagnostic={tested:0,noGain:0,loss:0,insufficient:0,guarded:0};
      pipeDiagnostics.set(p.pipeId,diagnostic);
      const pipe=rawPipes.get(p.pipeId);
      if(!pipe||!eligible(pipe)||!Array.isArray(pipe.focus)||conflictingPipeIds.has(pipe.id)){diagnostic.guarded++;continue;}
      const current=pipe.focus.filter(valid);
      const catalogKeys=new Set(eligibleBlends.flatMap(b=>[b.blend_type,b.blend_family]).filter(valid).map(key));
      const shared=current.filter(v=>!nonAromatic(v)&&catalogKeys.has(key(v))&&current.filter(other=>key(other)===key(v)).length===1&&assessed.some(other=>other.pipeId!==p.pipeId&&catalogDesignations(rawPipes.get(other.pipeId)||{}).some(d=>d.key===key(v))));
      if(!current.length)shared.push(null);
      // Consider a narrowly scoped additional actual family, not only replacing the same label.
      // Do not keep adding broad labels to already multiply-classified records.
      if(current.length===1 && catalogKeys.has(key(current[0])) && !nonAromatic(current[0]))shared.push(null);
      const evidence=new Map();
      for(const b of eligibleBlends){
        const n=pairLog.get(pipe.id+':'+b.id)||0;
        const family=b.blend_type||b.blend_family;
        const strategyLane=[...strategyFamilies.values()].find(l=>l.blendIds.includes(b.id)&&l.candidates.some(c=>c.pipe.id===pipe.id&&c.undesignatedIds.includes(b.id)));
        if(valid(family)&&(gapFamilies.has(key(family))||n>0||strategyLane)&&!current.some(v=>key(v)===key(family))&&safe(current,family))evidence.set(family,(evidence.get(family)||0)+n);
      }
      if(!shared.length||!evidence.size)diagnostic.guarded++;
      for(const [family,logs] of evidence)for(const replace of shared){
        const next=replace===null?[...current,family]:current.map(v=>v===replace?family:v);
        if(current.length&&(current.some(aromatic)!==next.some(aromatic)||current.some(nonAromatic)!==next.some(nonAromatic))){diagnostic.guarded++;continue;}
        diagnostic.tested++;
        const result=buildPairingInsights({pipes:[{...pipe,focus:next}],blends:eligibleBlends,userProfile:ctx.userProfile,blendsPerPipe:eligibleBlends.length});
        const replacement=normalizeRows(result.pipeRows)[0];if(!replacement){diagnostic.insufficient++;continue;}
        const hypothetical=assessed.map(r=>r.pipeId===pipe.id?replacement:r);
        const functionalAfter=compatibleSet(hypothetical);
        if([...functionalBaseline].some(id=>!functionalAfter.has(id))){diagnostic.loss++;continue;}
        const after=topSet(hypothetical);
        const gained=[...after].filter(id=>!baseline.has(id)), lost=[...baseline].filter(id=>!after.has(id));
        if(lost.length){diagnostic.loss++;continue;}
        const comparedRows=assessed.filter(r=>r.pipeId!==pipe.id);
        const overlap=(row,other)=>row.matches.slice(0,5).filter(m=>other.matches.slice(0,5).some(n=>n.blendId===m.blendId)).length;
        const differentiation=comparedRows.reduce((sum,r)=>sum+overlap(p,r)-overlap(replacement,r),0);
        const shortOverlap=(row,other)=>row.matches.slice(0,3).filter(m=>other.matches.slice(0,3).some(n=>n.blendId===m.blendId)).length;
        const topThreeReduction=comparedRows.reduce((sum,r)=>sum+shortOverlap(p,r)-shortOverlap(replacement,r),0);
        const afterThree=topSet(assessed.map(r=>r.pipeId===pipe.id?replacement:r),3);
        const additionalThree=[...afterThree].filter(id=>!baselineThree.has(id)).length;
        const lossThree=[...baselineThree].filter(id=>!afterThree.has(id)).length;
        if(!gained.length&&differentiation<=0&&topThreeReduction<=0){diagnostic.noGain++;continue;}
        const gainedRelevant=replacement.matches.slice(0,5).filter(m=>gained.includes(m.blendId)&&!conflictingBlendIds.has(m.blendId)&&m.score>=6&&(m.confidence??0)>=0.6);
        if(gainedRelevant.length!==gained.length){diagnostic.insufficient++;continue;}
        const relevant=gained.length?gainedRelevant:replacement.matches.slice(0,5).filter(m=>{const b=rawBlends.get(m.blendId);return [b?.blend_type,b?.blend_family].some(v=>key(v)===key(family))&&!conflictingBlendIds.has(m.blendId)&&m.score>=6&&(m.confidence??0)>=0.6;});
        if(!relevant.length){diagnostic.insufficient++;continue;}
        // Without linked history, require actual internal dimensions and documented taxonomy. Strong documented scenarios need explicit evidence verification.
        const physical=pipeCatalogProfile(pipe);
        if(!logs&&(!physical.diameter||!physical.depth||!relevant.some(m=>{const b=rawBlends.get(m.blendId);return valid(b?.blend_type)&&valid(b?.cut)&&Array.isArray(b?.tobacco_components)&&b.tobacco_components.length>0;}))){diagnostic.insufficient++;continue;}
        const confidence=relevant.reduce((sum,m)=>sum+(m.confidence??0),0)/relevant.length;
        const fit=relevant.reduce((sum,m)=>sum+m.score/10,0)/relevant.length;
        const evidenceFit=(confidence+fit+Number(!!(physical.diameter&&physical.depth))+Number(logs>0))/4;
        const familyIds=new Set(eligibleBlends.filter(b=>key(b.blend_type||b.blend_family)===key(family)).map(b=>b.id));
        const pipeJournal=summarizeJournalEvidence(journal.filter(l=>l.pipe_id===pipe.id));
        const familyJournal=summarizeJournalEvidence(journal.filter(l=>l.pipe_id===pipe.id&&familyIds.has(l.blend_id)));
        const historyExplanation='Whole pipe history: '+journalEvidenceSentence(pipeJournal)+' Proposed '+family+' family: '+(familyJournal.logs?journalEvidenceSentence(familyJournal):'No linked journal entries for this proposed family. That does not mean the pipe has no other history.');
        const strategyAfter=analyzePipeCoverage(strategyItems.map(i=>i.module==='pipe'&&i.id===pipe.id?{...i,raw:{...i.raw,focus:next},specialization:next}:i),{pairingChart:hypothetical},{complete:true});
        const laneChanges=strategyAfter.lanes.map(l=>({lane:l,before:strategy.lanes.find(b=>b.dimension===l.dimension&&b.key===l.key)}));
        if(laneChanges.some(({lane,before})=>before&&before.designatedBlendIds.some(id=>!lane.designatedBlendIds.includes(id)))){diagnostic.loss++;continue;}
        const strategyGain=laneChanges.reduce((n,{lane,before})=>n+Math.max(0,lane.designatedCoverage-(before?.designatedCoverage||0)),0);
        candidates.push({strategyGain,evidenceFit,differentiation,topThreeReduction,additionalThree,lossThree,id:pipe.id,name:pipe.name,from:current.join(', '),to:next.join(', '),next,expected:pipe.focus,family,logs,familyJournal,relevantBlendNames:relevant.map(m=>rawBlends.get(m.blendId)?.name||m.blendId),approvalEligible:logs>0&&!conflictingPipeIds.size&&!conflictingBlendIds.size,verificationEligible:!logs&&!conflictingPipeIds.size&&!conflictingBlendIds.size&&confidence>=0.8&&!!physical.diameter&&!!physical.depth&&valid(pipe.bowl_material)&&relevant.some(m=>{const b=rawBlends.get(m.blendId);return [b?.blend_type,b?.blend_family].some(v=>key(v)===key(family))&&valid(b?.cut)&&Array.isArray(b?.tobacco_components)&&b.tobacco_components.length>0;}),gained:gained.map(id=>rawBlends.get(id)?.name||id).join('; ')||'None — differentiation only',gain:gained.length,after:after.size,before:baseline.size,
          evidence:(logs?logs+' existing linked history record(s) for '+family:'Modeled-only catalog comparison; recorded chamber dimensions and blend characteristics; no linked history for the proposed family supports a change')+'; '+historyExplanation+' '+physical.description+'; mean modeled evidence confidence '+Math.round(confidence*100)+'%; '+differentiation+' net shared positions removed; no previously represented blend lost in this one-change model. Independent hypothetical, not a performance or use recommendation.'+(conflictingPipeIds.size||conflictingBlendIds.size?' Provisional baseline; resolve conflicting catalog evidence before approving a classification change.':'')});
      }
    }
    const aggregate={tested:0,noGain:0,loss:0,insufficient:0,guarded:0};
    for(const p of g)for(const k of Object.keys(aggregate))aggregate[k]+=pipeDiagnostics.get(p.pipeId)?.[k]||0;
    scenarioDiagnostics.set(g,aggregate);
    const ranked=rankSpecializationScenarios(candidates,goal);
    candidatePool.push(...ranked);
    if(ranked.length){
      scenarios.push(ranked[0]);
      for(const objective of SPECIALIZATION_GOALS){
        const option=rankSpecializationScenarios(candidates,objective.id)[0];
        goalAlternatives.push({...option,group:g.map(p=>p.name).join(" / "),goal:objective.label,selected:objective.id===goal?"Selected review goal":"Comparison only",evidencePercent:Math.round(option.evidenceFit*100),tradeoff:option.gain+" additional catalog records; "+option.strategyGain+" additional category-designation links; "+option.differentiation+" net shared top-five positions removed; "+option.topThreeReduction+" net shared top-three positions removed; "+option.additionalThree+" added / "+option.lossThree+" lost top-three records; "+(option.approvalEligible?"eligible for explicit review":"verification required")});
      }
    }
  }
  scenarios.splice(0,scenarios.length,...rankSpecializationScenarios(scenarios,goal));
  const balancingRows=[...inScopePipes].map(id=>{
    const pipe=rawPipes.get(id)||{}, d=pipeDiagnostics.get(id), chosen=scenarios.find(s=>s.id===id);
    const current=catalogDesignations(pipe).map(v=>v.label||v.key).join("; ")||"Unassigned";
    const status=chosen?(chosen.approvalEligible?"Optional review — explicit approval required":"Optional comparison — evidence verification required"):!eligiblePipeIds.has(id)?"Excluded by catalog scope":!scenarioBaselineVerified?"Incomplete or unverified scoring matrix":!d?"Not assessed":d.tested===0?"No eligible alternative under classification safeguards":d.tested===d.loss?"Existing coverage protected":"Retain saved classification under selected goal";
    return {name:pipe.name||id,current,status,proposed:chosen?.to||"—",tested:d?.tested||0,details:d?d.noGain+" no gain; "+d.loss+" coverage loss; "+d.insufficient+" insufficient evidence; "+d.guarded+" safeguard exclusions":"Not compared"};
  });
  const groups=duplicateGroups.map(g=>{
    const evidence=[], d=scenarioDiagnostics.get(g)||{};
    for(let i=0;i<g.length;i++)for(let j=i+1;j<g.length&&evidence.length<20;j++){
      const a=rawPipes.get(g[i].pipeId)||{},b=rawPipes.get(g[j].pipeId)||{};
      const c=compareCatalogProfiles(a,b);
      evidence.push(g[i].name+' / '+g[j].name+': '+c.status+(c.differences.length?' ('+c.differences.join('; ')+')':'')+(c.missing.length?'; missing: '+c.missing.join(', '):''));
    }
    return {name:g.map(p=>p.name).join(' / '),pipes:g.length,blends:g[0].matches.slice(0,5).map(m=>m.blendName).join('; '),scenarioReview:(d.tested||0)+' compared; '+(d.noGain||0)+' no coverage or differentiation gain; '+(d.loss||0)+' lost existing coverage; '+(d.insufficient||0)+' insufficient evidence; '+(d.guarded||0)+' guard exclusions',physicalEvidence:evidence.join(' | ')+(g.length*(g.length-1)/2>evidence.length?' (first 20 comparisons)':''),status:scenarios.some(s=>g.some(p=>p.pipeId===s.id))?'Independent catalog scenario available':'No no-loss evidence-backed catalog change established'};
  });
  const nearPairs=[]; let nearLimit=false;
  if(complete){
    // Index each four-record subset of a top-five list; avoid a quadratic scan
    // of unrelated records. Pairs sharing all five are already in exact groups.
    const index=new Map(), seen=new Set();
    outer: for(const p of assessed.filter(r=>r.matches.length>=5)){
      const ids=p.matches.slice(0,5).map(m=>String(m.blendId)).sort();
      for(let skip=0;skip<5;skip++){
        const subset=JSON.stringify(ids.filter((_,i)=>i!==skip));
        const bySignature=index.get(subset)||new Map(), sig=signature(p);
        for(const [otherSig,others] of bySignature){
          if(sig===otherSig)continue;
          for(const q of others){
          const pairKey=JSON.stringify([String(p.pipeId),String(q.pipeId)].sort());if(seen.has(pairKey))continue;seen.add(pairKey);
          const left=p.matches.slice(0,5),right=q.matches.slice(0,5),aIds=new Set(left.map(m=>m.blendId)),bIds=new Set(right.map(m=>m.blendId));
          const profile=compareCatalogProfiles(rawPipes.get(p.pipeId)||{},rawPipes.get(q.pipeId)||{});
          nearPairs.push({name:p.name+' / '+q.name,common:left.filter(m=>bIds.has(m.blendId)).map(m=>m.blendName).join('; '),distinct:p.name+': '+left.filter(m=>!bIds.has(m.blendId)).map(m=>m.blendName).join('; ')+' / '+q.name+': '+right.filter(m=>!aIds.has(m.blendId)).map(m=>m.blendName).join('; '),physical:profile.status+(profile.differences.length?'; '+profile.differences.join('; '):''),missing:profile.missing.join(', ')||'None among checked fields'});
          if(nearPairs.length>=2000){nearLimit=true;break outer;}
        }
        }
        const same=bySignature.get(sig)||[];same.push(p);bySignature.set(sig,same);index.set(subset,bySignature);
      }
    }
  }
  const concentrationRows=rows.filter(r=>r.score!=null).sort((a,b)=>b.topThree-a.topThree||b.topFive-a.topFive||a.name.localeCompare(b.name));
  const topThreeSlots=assessed.reduce((n,p)=>n+Math.min(3,p.matches.length),0);
  const sixSlots=concentrationRows.slice(0,6).reduce((n,r)=>n+r.topThree,0);
  const under=rows.filter(r=>r.category==='Outside top five'),evaluated=rows.filter(r=>r.score!=null);
  const catRows=['Outside top five','Single-pipe representation','Multiple-pipe representation','Not evaluated','Partial matrix'].map(name=>({name,value:rows.filter(r=>r.category===name).length}));
  const historyReview=rows.filter(r=>r.historyCategory!=='Linked within last 90 days');
  const columns=[col('name','Blend record'),col('category','Coverage category'),col('secondary','Alternative catalog view'),col('topThree','Top-three lists','number'),col('topFive','Top-five lists','number'),col('rank','Highest position','number'),col('bestPipe','Highest modeled pipe record(s)'),col('score','Score /10','number')];
  const detailColumns=[col('name','Blend record'),col('bestPipe','Highest modeled pipe record(s)'),col('evidence','Assessment'),col('gapMargin','Nearest top-five score gap','number'),col('evidenceStatus','Evidence integrity'),col('evidenceQuality','Confidence and source evidence'),col('scoreBreakdown','Recorded model component scores'),col('pipeProfile','Leading pipe physical profile'),col('characteristics','Recorded blend metadata')];
  const historyColumns=[col('name','Blend record'),col('historyCategory','Historical coverage'),col('logCount','Linked records','number'),col('historical','Historical pipe records'),col('lastLog','Last recorded','date')];
  const journalRows=[...rawPipes.values()].filter(p=>inScopePipes.has(p.id)).flatMap(p=>{
    const groups=pipeJournalGroups(p,journal);
    return (groups.length?groups:[{scope:'No linked history',...summarizeJournalEvidence([])}]).map(g=>({id:p.id,variantId:g.variantId,name:p.name||p.id,...g,observations:[g.latestCondition&&'Condition: '+g.latestCondition.text,g.latestResidual&&'Residual aroma: '+g.latestResidual.text].filter(Boolean).join('; ')||'Not recorded'}));
  });
  const journalTable={id:'pipe-journal-evidence',title:'Journal evidence — recorded pipe and bowl history',columns:[col('name','Pipe record'),col('scope','Bowl attribution'),col('logs','Linked entries','number'),col('durationCount','Elapsed time recorded','number'),col('medianDuration','Median recorded minutes','number'),col('ratingCount','Rating recorded','number'),col('quantityCount','Quantity recorded','number'),col('conditionCount','Condition notes','number'),col('residualCount','Residual-aroma notes','number'),col('observations','Most recent recorded observations')],rows:journalRows,note:'Historical documentation only. An unspecified or unverified bowl is never attributed to another bowl. Missing entries are unknown. Time, ratings and amounts do not change catalog scores or set targets.'};
  return {
    balancingCandidates:rankSpecializationScenarios(candidatePool,goal),
    kpis:[{label:'Eligible pipe records',value:eligiblePipeIds.size,sub:inScopePipes.size+' in scope; '+(inScopePipes.size-eligiblePipeIds.size)+' excluded or inactive'},{label:'Blend records assessed',value:evaluated.length,sub:rows.length+' in scope'},{label:'Represented in top five',value:baseline.size,sub:evaluated.length+' evaluated'+(complete?'':' (provisional)')},{label:'Outside all top fives',value:under.length},{label:'Identical top-five groups',value:duplicateGroups.length},{label:'No linked history',value:rows.filter(r=>!r.logCount).length},{label:'Not evaluated',value:rows.length-evaluated.length}],
    charts:[{id:'blend-coverage-distribution',type:'bar',title:'Blend representation across pipe lists',data:catRows,drillIds:Object.fromEntries(catRows.map(c=>[c.name,rows.filter(r=>r.category===c.name).map(r=>r.id)]))}],
    tables:[roleTable,journalTable,{id:'underrepresented-blends',title:'Outside every pipe top five — alternate catalog view',columns,rows:under,note:'Highest modeled pipe records are references to the existing score matrix, not a recommendation to use tobacco.'},{id:'every-blend',title:'Every blend — complete coverage register',columns,rows},{id:'ranking-concentration',title:'Ranking concentration — all assessed blend records',columns:[col('name','Blend record'),col('topThree','Top-three appearances','number'),col('topFive','Top-five appearances','number'),col('category','Coverage category')],rows:concentrationRows,note:'Counts use the existing unmodified catalog scores. Repeated high rankings are not evidence of physical identity. These are catalog distribution indicators, not usage recommendations.'},{id:'identical-top-three',title:'Identical top-three sets',columns:[col('name','Pipe records'),col('pipes','Pipe count','number'),col('blends','Shared top-three records')],rows:repeatedThree.map(g=>({name:g.map(p=>p.name).join(' / '),pipes:g.length,blends:g[0].matches.slice(0,3).map(m=>m.blendName).join('; ')})),note:'Includes groups that differ in fourth and fifth place.'},{id:'coverage-evidence',title:'Evidence for each blend record',columns:detailColumns,rows},{id:'history-coverage',title:'Historical documentation review — missing, older or undated links',columns:historyColumns,rows:historyReview,note:'90 days is a reporting window, not a target for use. Missing historical links do not prove non-use.'},{id:'identical-top-five',title:'Identical top-five groups (order-independent)',columns:[col('name','Pipe records'),col('pipes','Pipe count','number'),col('blends','Shared top-five records'),col('status','Assessment'),col('scenarioReview','Scenario review outcomes'),col('physicalEvidence','Recorded physical differences')],rows:groups,note:'Same ranking set is not proof of physical redundancy.'},{id:'near-overlap',title:'Near-identical ranking sets — four of five shared records',columns:[col('name','Pipe records'),col('common','Shared records'),col('distinct','Different records'),col('physical','Physical evidence'),col('missing','Unavailable comparison fields')],rows:nearPairs,note:(nearLimit?'Pair detail capped at 2,000; additional pairs may exist. ':'')+'Four shared records is a catalog overlap indicator, not evidence of duplicate identity or a basis for automatic label changes.'},{id:'catalog-evidence-review',title:'Catalog evidence verification register',columns:[col('name','Record or bowl'),col('scope','Comparison scope'),col('recordedValues','Exact saved values'),col('issues','Recorded values to verify'),col('missing','Unavailable evidence')],rows:flaggedRecords,note:'Read-only catalog review; missing fields are not imputations. Check recorded measurements and descriptions against existing documentation before editing.'},{id:'balancing-review',title:'Collection balancing — every pipe record',columns:[col('name','Pipe record'),col('current','Saved designations'),col('status','Review outcome'),col('proposed','Hypothetical designations'),col('tested','Comparisons','number'),col('details','Evidence and safeguards')],rows:balancingRows,note:'Retain means no alternative was selected under the current goal and safeguards; it does not establish that the designation is objectively optimal.'},{id:'goal-alternatives',title:'Specialization goal comparison',columns:[col('group','Ranking group'),col('goal','Objective'),col('selected','Status'),col('name','Pipe record'),col('to','Hypothetical labels'),col('evidencePercent','Evidence index /100','number'),col('tradeoff','Trade-offs')],rows:goalAlternatives,note:'Only the selected goal supplies a review option for each group or independent record. Each alternative is independent; evidence index summarizes recorded confidence, modeled evidence, measurements and history presence, not a probability. No change is automatic.'},{id:'coverage-scenarios',title:'Optional evidence-backed catalog scenarios',columns:[col('name','Pipe'),col('from','Current labels'),col('to','Hypothetical labels'),col('gained','Additional represented records'),col('before','Before','number'),col('after','After','number'),col('evidence','Evidence and constraints')],rows:scenarios,note:'Each scenario is independent; Curator opens the collection balancing workflow to regenerate and validate the full selected set. Only evidence-supported options are eligible for approval; modeled-only alternatives require independent verification. No change is made by this report.'}],
    insights:[{title:'Collection Strategy evidence',text:strategy.coverage.filter(r=>r.status==='Covered').length+' of '+strategy.coverage.length+' eligible records have reliable modeled compatibility; '+roleTable.rows.length+' family/cut designation gaps or mismatches have a separate catalog review. Hypothetical family changes preserve existing functional and designated-category coverage. Cut annotations are separate and do not change scores.'},{title:'Specialization review goal',text:specializationGoalLabel(goal)+'. '+SPECIALIZATION_GOALS.find(g=>g.id===goal).description+' The same existing scores and no-loss evidence requirements apply to every goal. All eligible records are reviewed, including overlapping and ungrouped records; Shared labels, unassigned records, and a narrow additional documented family on singly classified records are compared.'},{title:'Complete coverage',text:(complete?'':'Partial matrix: final coverage is provisional. ')+evaluated.length+' of '+rows.length+' blend records had modeled relationships; '+under.length+' appear in no pipe top five. '+baseline.size+' distinct blend records are represented.'},{title:'Top-three concentration',text:complete?(topThreeSlots?sixSlots+' of '+topThreeSlots+' top-three positions ('+Math.round(sixSlots/topThreeSlots*100)+'%) are occupied by the six most frequently listed records; '+baselineThree.size+' distinct records represented; '+repeatedThree.length+' identical top-three groups.':'No top-three positions evaluated.'):'Partial matrix; top-three concentration is provisional.'},{title:'Duplicate ranking sets',text:duplicateGroups.length+' group(s) have identical top-five sets. '+(nearLimit?'At least ':'')+nearPairs.length+' pipe pairs share four of five records with a distinct fifth. '+scenarios.length+' no-loss hypothetical catalog comparisons were found.'},{title:'Catalog evidence verification',text:(conflictingPipeIds.size||conflictingBlendIds.size?'Model conclusions are provisional: '+conflictingPipeIds.size+' eligible pipe record(s) and '+conflictingBlendIds.size+' eligible blend record(s) contain conflicting evidence. ':'')+flaggedRecords.length+' of '+evidenceRecords.length+' pipe, bowl and blend entries have missing or potentially inconsistent documented fields. '+evidenceRecords.filter(r=>r.issueCount).length+' have recorded values to verify.'}],
    recommendations:[{title:'Review catalog evidence',text:'Check representation gaps and documented classifications; no record is excluded based on favorite status or frequency of logs. Review optional catalog scenarios individually.'}],
    disclosures:['The existing canonical scoring matrix is used, including explicitly saved preferences and specialization, plus recorded physical and blend characteristics. Frequency and favorite flags are not additional ranking weights. Interchangeable bowls are assessed individually, then grouped under their parent pipe for coverage counts; each relationship retains the leading bowl profile and tied bowl names. Ties at the displayed top score remain visible; technical evidence and confidence resolve list ordering before record names. Historical counts are descriptive, not evidence of non-use. Existing model scores have not been recalculated to correct suspect measurements; affected conclusions are provisional. Scores are estimates and not recommendations to consume, acquire or restock tobacco.'],
  };
}
