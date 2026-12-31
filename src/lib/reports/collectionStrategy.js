/**
 * Collection strategy: deterministic, scoped decision support, not a purchase
 * recommendation. The pairing matrix comes from the canonical scorer.
 */
import { MODULE_LABELS } from "./reportModel";
import { isCatalogComparisonEligible, compareCatalogScores } from "@/lib/collection/catalogPairingScope";
import { currentSpecializations } from "@/lib/collection/specialization";
import { pipeCatalogProfile } from "@/lib/collection/pipeCatalogProfile";
import { reviewCatalogEvidence } from "@/lib/collection/catalogEvidenceReview";
import { pipePreferenceEvidence } from "@/lib/collection/pipeCatalogPreferences";
import { rankSpecializationScenarios, resolveSpecializationGoal, specializationGoalLabel } from "@/lib/collection/specializationGoals";
import { isActiveRecord } from "@/lib/collection/activeFilters";

export const STRATEGY_THRESHOLDS = Object.freeze({ compatible: 6, strong: 8, confidence: 0.6, overlap: 0.75 });
const sources = { pipe:"pipes", tobacco:"blends", whiskey:"bottles", cigar:"cigars", wine:"wines" };
const clean = v => String(v??"").trim().replace(/[_-]+/g," ").replace(/\s+/g," ").toLowerCase();
const known = v => !!clean(v) && !/^(unknown|unclassified|unspecified|other|n\/a|none|not applicable|not recorded)$/.test(clean(v));
const pct = (n,d) => d ? Math.round(n/d*100) : 0;
const positive = v => Number.isFinite(Number(v)) && Number(v)>0;
const ordered = (a,b) => String(a).localeCompare(String(b));
const columns = (...pairs) => pairs.map(([key,label])=>({key,label,...(["evidence","action","history","leading","rare","interpretation","designatedNames","records"].includes(key)?{pdfWidth:2}:["compatibleCount","strongCount","blends","covered","designated","designatedCoverage","distinct","sessions"].includes(key)?{pdfWidth:0.65}:{} )}));
const table = (id,title,cols,rows,note) => ({id,title,columns:columns(...cols),rows,note});
const keyOf = i => i.module+":"+i.id;
const current = r => isActiveRecord(r) && r.retired!==true && (!r.lifecycle_status || clean(r.lifecycle_status)==="active");
const familyKey = v => {
  const s=clean(v).replace(/\s*[/&+]\s*/g," ");
  if (/^(vaper|va per|virginia perique)$/.test(s)) return "virginia perique";
  if (/^(english|balkan|english balkan|latakia blend|full english oriental|oriental turkish)$/.test(s)) return "english balkan";
  if (/^(aromatics?|light aromatics?|medium aromatics?|heavy aromatics?)$/.test(s)) return "aromatic";
  if (/^(burley based|burley)$/.test(s)) return "burley";
  if (/^(va|straight virginia|virginia)$/.test(s)) return "virginia";
  return s;
};
const cutKey = v => {
  const s=clean(v);
  return /^(flake|broken flake|navy flake)$/.test(s) ? "flake family" : s;
};
const declared = (p,dimension,label) => (p.raw ? currentSpecializations(p.raw) : p.specialization||[]).some(focus=>{
  const text=clean(focus).replace(/\s+(specialist|specialization|dedicated|only)$/,"").replace(/^dedicated (to )?/,"");
  return (dimension==="Family" ? familyKey(text):cutKey(text))===label;
});
const familyLabel = v => v==="virginia perique"?"Virginia / Perique":v==="english balkan"?"English / Balkan":v;
const cutLabel = v => v==="flake family"?"Flake family":v;
const tracked = (ctx) => {
  const entries=[];
  for(const [module,source] of Object.entries(sources)){
    const raw=new Map((ctx.data?.[source]||[]).map(r=>[r.id,r]));
    for(const item of (ctx.items||[]).filter(i=>i.module===module)){
      const r=raw.get(item.id);
      if(!r || !current(r) || r.wishlist===true || r.shopping_list===true) continue;
      // An empty/quantity-unknown consumable is not evidence of active inventory.
      const inStock=module==="pipe" || (item.quantity>0 && !(module==="whiskey" && clean(r.fill_level)==="empty"));
      if(inStock) entries.push({...item,raw:r});
    }
  }
  return entries;
};

const validScore = m => m && m.score!=null && Number.isFinite(Number(m.score));
const reliable = m => validScore(m) && m.confidence!=null && Number(m.confidence)>=STRATEGY_THRESHOLDS.confidence;
const compatible = m => reliable(m) && m.score>=STRATEGY_THRESHOLDS.compatible;
const T = STRATEGY_THRESHOLDS;

/** A missing or low-confidence score is not evidence of incompatibility. */
export function analyzePipeCoverage(items,pairing,{complete=true}={}){
  const pipes=items.filter(i=>i.module==="pipe" && isCatalogComparisonEligible(i.raw));
  const blends=items.filter(i=>i.module==="tobacco" && isCatalogComparisonEligible(i.raw));
  const rowMap=new Map((pairing?.pairingChart||[]).map(r=>[r.pipeId,new Map((r.matches||[]).map(m=>[m.blendId,m]))]));
  const coverage=blends.map(b=>{
    const matches=pipes.map(p=>({pipe:p,match:rowMap.get(p.id)?.get(b.id)}));
    const evaluated=matches.filter(x=>reliable(x.match));
    const candidates=evaluated.filter(x=>compatible(x.match)).sort((a,b)=>compareCatalogScores(a.match,b.match)||ordered(a.pipe.name,b.pipe.name));
    const best=matches.filter(x=>validScore(x.match)).sort((a,b)=>b.match.score-a.match.score)[0];
    const classified=known(b.raw.blend_family)||known(b.raw.blend_type);
    let status="Uncertain";
    if(candidates.length && classified) status="Covered";
    else if(complete && !pipes.length && !items.some(i=>i.module==="pipe")) status="Coverage gap";
    else if(complete && pipes.length && evaluated.length===pipes.length && classified && !items.some(i=>i.module==="pipe"&&!isCatalogComparisonEligible(i.raw))) status="Coverage gap";
    return {id:b.id,module:"tobacco",name:b.name,detailPath:b.detailPath,blend:b,category:b.category,cut:b.subCategory||"Not recorded",status,candidates,
      compatibleCount:candidates.length,strongCount:candidates.filter(x=>x.match.score>=T.strong).length,
      evaluated:evaluated.length,total:pipes.length,best:best?best.pipe.name+" ("+best.match.score+"/10)":"Not evaluated",
      evidence:status==="Covered"?candidates.length+" compatible; "+evaluated.length+"/"+pipes.length+" reliable scores":status==="Coverage gap"?(pipes.length?"All "+pipes.length+" scored below "+T.compatible+"/10":"No active pipe in scope"):"Incomplete, excluded or low-confidence evidence"};
  });
  const dimensions=[["Family",b=>known(b.raw.blend_family)?b.raw.blend_family:b.raw.blend_type,familyKey,familyLabel],["Cut",b=>b.raw.cut,cutKey,cutLabel]];
  const lanes=[];
  for(const [dimension,get,normalize,labelFor] of dimensions){
    const groups=new Map();
    for(const row of coverage){
      const value=get(row.blend);
      if(!known(value))continue;
      const key=normalize(value);
      if(!groups.has(key))groups.set(key,[]);
      groups.get(key).push(row);
    }
    for(const [key,rows] of groups){
      const designated=pipes.filter(p=>declared(p,dimension,key));
      const covered=rows.filter(r=>r.status==="Covered").length;
      const gaps=rows.filter(r=>r.status==="Coverage gap").length;
      const uncertain=rows.length-covered-gaps;
      const designatedBlendIds=rows.filter(r=>r.candidates.some(x=>designated.some(p=>p.id===x.pipe.id))).map(r=>r.id);
      const designatedCoverage=designatedBlendIds.length;
      const pool=new Map();
      for(const row of rows)for(const x of row.candidates){
        const entry=pool.get(x.pipe.id)||{pipe:x.pipe,n:0,score:0,confidence:0,strong:0,blendIds:[],undesignatedIds:[]};
        entry.n++;entry.score+=x.match.score;entry.confidence+=Number(x.match.confidence);entry.strong+=Number(x.match.score>=T.strong);entry.blendIds.push(row.id);
        if(!row.candidates.some(y=>designated.some(p=>p.id===y.pipe.id)))entry.undesignatedIds.push(row.id);
        pool.set(x.pipe.id,entry);
      }
      const best=[...pool.values()].sort((a,b)=>b.n-a.n||b.score/b.n-a.score/a.n||ordered(a.pipe.name,b.pipe.name))[0];
      const status=gaps?"Coverage gap present":uncertain?"Coverage uncertain":!complete?"Provisional coverage":!designated.length?"Specialization gap":designatedCoverage===rows.length?"Documented coverage":"Designation mismatch";
      lanes.push({dimension,category:labelFor(key),status,blends:rows.length,covered,gaps,uncertain,designated:designated.length,designatedCoverage,
        best:best?best.pipe.name+" ("+best.n+"/"+rows.length+" blends)":"—",
        key, designatedBlendIds, blendIds:rows.map(r=>r.id), candidates:[...pool.values()], bestPipe:best?.pipe, designatedNames:designated.map(p=>p.name).join(", ")||"None recorded"});
    }
  }
  return {coverage,lanes,pipes,blends,rowMap};
}

/** One shared category review for Strategy, Specialization and Balancing.
 * A category role is a catalog annotation, not a score bonus or an instruction to use an item. */
export function strategyDesignationReview(pipe,{goal="balanced",userProfile={},complete=true,conflictingPipeIds,conflictingBlendIds}={}){
  if(!complete||pipe.pipes.some(p=>pipe.blends.some(b=>!validScore(pipe.rowMap.get(p.id)?.get(b.id))||pipe.rowMap.get(p.id)?.get(b.id)?.confidence==null)))return [];
  const conflicts=reviewCatalogEvidence(pipe.pipes.map(p=>p.raw),pipe.blends.map(b=>b.raw)).filter(r=>r.materialConflict);
  conflictingPipeIds=conflictingPipeIds||new Set(conflicts.filter(r=>r.module==="pipe").map(r=>r.id));
  conflictingBlendIds=conflictingBlendIds||new Set(conflicts.filter(r=>r.module==="tobacco").map(r=>r.id));
  const objective=resolveSpecializationGoal(goal);
  const eligible=pipe.lanes.filter(l=>["Specialization gap","Designation mismatch"].includes(l.status));
  return eligible.map(l=>{
    const candidates=l.candidates.filter(c=>!conflictingPipeIds.has(c.pipe.id)&&!c.blendIds.some(id=>conflictingBlendIds.has(id))&&c.undesignatedIds.length).map(c=>{
      const profile=pipeCatalogProfile(c.pipe.raw);
      const allCompatible=pipe.coverage.filter(row=>row.candidates.some(x=>x.pipe.id===c.pipe.id)).length;
      const specificity=allCompatible?c.n/allCompatible:0;
      const mean=c.score/c.n, confidence=c.confidence/c.n;
      return {...c,id:c.pipe.id,name:c.pipe.name,gain:c.undesignatedIds.length,differentiation:specificity,evidenceFit:(mean/10+confidence+Number(!!(profile.diameter&&profile.depth)))/3,mean,meanConfidence:confidence,profile,specificity};
    });
    const ranked=rankSpecializationScenarios(candidates,objective), best=ranked[0];
    return {name:l.dimension+": "+l.category,dimension:l.dimension,category:l.category,status:l.status,goal:specializationGoalLabel(objective),covered:l.covered,blends:l.blends,designatedCoverage:l.designatedCoverage,designated:l.designatedNames,
      candidate:best?.name||"No verified candidate",candidateId:best?.id,candidateOptions:ranked.map(c=>({id:c.id,name:c.name,summary:c.n+"/"+l.blends+" compatible; "+c.strong+" strong; "+c.gain+" additional designated records; mean "+c.mean.toFixed(2)+"/10; "+Math.round(c.meanConfidence*100)+"% confidence",physical:[c.profile.description,...pipePreferenceEvidence(c.pipe.raw,userProfile||{})].join("; "),gain:c.gain,compatibleCount:c.n,categoryCount:l.blends,strongCount:c.strong,evidenceFit:c.evidenceFit,specificity:c.specificity})),current:best?currentSpecializations(best.pipe.raw).join("; ")||"Unassigned":"—",coverage:best?best.n+"/"+l.blends:"—",gain:best?.gain??0,strong:best?.strong??0,mean:best?Math.round(best.mean*100)/100:null,confidence:best?Math.round(best.meanConfidence*100):null,
      physical:best?[best.profile.description,...pipePreferenceEvidence(best.pipe.raw,userProfile||{})].join("; "):"Verify missing or conflicting catalog evidence",
      alternatives:ranked.slice(1,4).map(c=>c.name+" ("+c.n+"/"+l.blends+" compatible; mean "+c.mean.toFixed(2)+"/10)").join("; ")||"None established",
      review:best?(l.dimension==="Cut"?"Optional cut annotation; preserve family and named-blend designations. No score change modeled.":"Review family designation against saved collector intent; no change modeled here."):"Evidence verification required; do not infer a gap in functional compatibility",
      specificity:best?Math.round(best.specificity*100):null,summary:best?best.n+"/"+l.blends+" compatible; "+best.strong+" strong; "+best.gain+" additional designated records; mean "+best.mean.toFixed(2)+"/10; "+Math.round(best.meanConfidence*100)+"% confidence; "+Math.round(best.specificity*100)+"% category specificity":"No candidate with verified evidence"};
  });
}
export function strategyDesignationTable(pipe,options={}){
  return table("strategy-role-review","Strategy-informed specialization review",[
    ["name","Category to review"],["status","Existing strategy finding"],["candidate","Catalog candidate"],["current","Existing labels"],["summary","Evidence summary"],["physical","Recorded physical and preference evidence"],["alternatives","Other candidates"],["review","Suggested record review"]
  ],strategyDesignationReview(pipe,options),"Uses the same category compatibility matrix as Collection Strategy. Category specificity is the share of the candidate’s reliable compatible records in the category. Best Match emphasizes evidence; Coverage emphasizes records without a compatible designated pipe; Differentiation emphasizes category specificity; Balanced combines them. These independent catalog annotations are read-only, not hypothetical score improvements or approval cards.");
}

const dimensions={
  pipe:[["Maker",i=>i.maker],["Shape",i=>i.raw.shape],["Bowl material",i=>i.raw.bowl_material],["Finish / craft",i=>i.raw.finish],["Production type",i=>i.raw.production_type],["Origin",i=>i.region]],
  tobacco:[["Manufacturer",i=>i.maker],["Blend family",i=>i.raw.blend_family||i.raw.blend_type],["Cut",i=>i.raw.cut],["Strength",i=>i.raw.strength]],
  whiskey:[["Distillery",i=>i.maker],["Type",i=>i.raw.type],["Region",i=>i.region],["Age statement",i=>i.raw.age],["Edition",i=>i.raw.edition]],
  cigar:[["Brand",i=>i.maker],["Vitola",i=>i.raw.vitola],["Wrapper",i=>i.raw.wrapper],["Strength",i=>i.raw.strength],["Origin",i=>i.region]],
  wine:[["Producer",i=>i.maker],["Style",i=>i.raw.style],["Varietal",i=>i.raw.varietal],["Region",i=>i.region],["Vintage",i=>i.raw.vintage]],
};
function groupBy(items,field){
  const groups=new Map();
  for(const i of items){
    const value=field(i);
    if(!known(value))continue;
    const key=clean(value);
    if(!groups.has(key))groups.set(key,{name:String(value).trim(),items:[]});
    groups.get(key).items.push(i);
  }
  return [...groups.values()].sort((a,b)=>b.items.length-a.items.length||ordered(a.name,b.name));
}
function diversityOf(items){
  const rows=[];
  for(const [module,fields] of Object.entries(dimensions)){
    const population=items.filter(i=>i.module===module);
    if(!population.length)continue;
    for(const [dimension,get] of fields){
      const groups=groupBy(population,get);
      const recorded=groups.reduce((n,g)=>n+g.items.length,0);
      const top=groups[0], rare=groups.filter(g=>g.items.length===1);
      rows.push({module:MODULE_LABELS[module],dimension,distinct:groups.length,recorded:recorded+"/"+population.length,missing:population.length-recorded,
        top:top?top.name+" ("+top.items.length+"/"+recorded+", "+pct(top.items.length,recorded)+"%)":"Not recorded",
        topShare:top?pct(top.items.length,recorded):0,topCount:top?.items.length||0,knownCount:recorded,
        rare:rare.map(g=>g.name).join(", ")||"—",rareCount:rare.length,groups,
        interpretation:!recorded?"Insufficient evidence":recorded<4?"Small sample":top.items.length/recorded>=0.6?"Concentrated; may be intentional":"No category reaches 60% of known records"});
    }
  }
  return rows;
}
const profiles={
  tobacco:[["Manufacturer",i=>i.maker],["Family",i=>i.raw.blend_family||i.raw.blend_type],["Cut",i=>i.raw.cut],["Strength",i=>i.raw.strength]],
  whiskey:[["Distillery",i=>i.maker],["Type",i=>i.raw.type],["Region",i=>i.region],["Age",i=>i.raw.age],["ABV",i=>i.raw.abv]],
  cigar:[["Brand",i=>i.maker],["Vitola",i=>i.raw.vitola],["Wrapper",i=>i.raw.wrapper],["Strength",i=>i.raw.strength]],
  wine:[["Producer",i=>i.maker],["Style",i=>i.raw.style],["Region",i=>i.region],["Varietal",i=>i.raw.varietal],["Vintage",i=>i.raw.vintage]],
};
function overlapOf(items,pipeAnalysis,usage){
  const rows=[];
  const assessment=[];
  const count=i=>usage.get(keyOf(i))?.size||0;
  const record=(module,group,evidence)=>rows.push({module:MODULE_LABELS[module],records:group.map(i=>i.name).join(" / "),evidence,
    history:group.map(i=>i.name+": "+count(i)+" linked logs"+(i.rating?" · rating "+i.rating:"")+(i.favorite?" · favorite":"")).join("; "),
    detailPath:group[0].detailPath,ids:group.map(i=>i.id)});
  // Physical similarity alone does not establish functional redundancy.
  const buckets=new Map();
  let measured=0, comparablePairs=0;
  for(const p of pipeAnalysis.pipes){
    const r=p.raw;
    if(!known(r.shape)||!known(r.bowl_material)||!positive(r.bowl_diameter_mm)||!positive(r.bowl_depth_mm))continue;
    measured++;
    const key=clean(r.shape)+"|"+clean(r.bowl_material);
    if(!buckets.has(key))buckets.set(key,[]);
    buckets.get(key).push(p);
  }
  for(const bucket of buckets.values()) for(let a=0;a<bucket.length;a++)for(let b=a+1;b<bucket.length;b++){
    const x=bucket[a],y=bucket[b];
    if(Math.abs(x.raw.bowl_diameter_mm-y.raw.bowl_diameter_mm)>2||Math.abs(x.raw.bowl_depth_mm-y.raw.bowl_depth_mm)>5)continue;
    const set=p=>new Set([...((pipeAnalysis.rowMap.get(p.id)||new Map()).entries())].filter(([,m])=>compatible(m)).map(([id])=>id));
    const xs=set(x),ys=set(y),intersection=[...xs].filter(id=>ys.has(id)).length,union=new Set([...xs,...ys]).size;
    if(xs.size>=2&&ys.size>=2)comparablePairs++;
    if(intersection<2||intersection/union<T.overlap)continue;
    record("pipe",[x,y],x.raw.shape+" / "+x.raw.bowl_material+"; measured chambers "+x.raw.bowl_diameter_mm+"×"+x.raw.bowl_depth_mm+" vs "+y.raw.bowl_diameter_mm+"×"+y.raw.bowl_depth_mm+" mm; "+intersection+"/"+union+" compatible blend overlap ("+pct(intersection,union)+"%)"+". Designations: "+(x.specialization.join(", ")||"none")+" vs "+(y.specialization.join(", ")||"none"));
  }
  if(items.some(i=>i.module==="pipe"))assessment.push({module:"Pipes",eligible:measured,total:items.filter(i=>i.module==="pipe").length,detail:comparablePairs+" physically comparable pairs had at least two reliable compatible relationships each; "+rows.length+" candidate pairs exceeded the overlap threshold."});
  for(const [module,fields] of Object.entries(profiles)){
    const groups=new Map();
    const population=items.filter(x=>x.module===module);
    let eligible=0;
    for(const i of population){
      const values=fields.map(([,get])=>get(i));
      if(!values.every(known))continue;
      eligible++;
      const key=values.map(clean).join("|");
      if(!groups.has(key))groups.set(key,{items:[],values});
      groups.get(key).items.push(i);
    }
    for(const g of groups.values())if(g.items.length>1)record(module,g.items,fields.map(([label],n)=>label+": "+g.values[n]).join(" · ")+"; similar documented profile, not duplicate identity");
    if(population.length)assessment.push({module:MODULE_LABELS[module],eligible,total:population.length,detail:[...groups.values()].filter(g=>g.items.length>1).length+" matching profile groups among records with all required profile fields."});
  }
  return {rows,assessment};
}

export function buildCollectionStrategy(ctx,{complete=true}={}){
  const items=tracked(ctx);
  const pipe=analyzePipeCoverage(items,ctx.pairing,{complete});
  const usage=new Map();
  for(const e of ctx.usage||[]){
    const key=e.module+":"+e.itemId;
    if(!usage.has(key))usage.set(key,new Set());
    usage.get(key).add(e.sessionKey);
  }
  const diversity=diversityOf(items);
  const {rows:overlaps,assessment:overlapAssessment}=overlapOf(items,pipe,usage);
  const preferences=[];
  for(const module of Object.keys(sources)){
    const population=items.filter(i=>i.module===module);
    if(!population.length)continue;
    const groups=groupBy(population,i=>i.category);
    const logged=population.filter(i=>usage.get(keyOf(i))?.size);
    const sessions=new Set(population.flatMap(i=>[...(usage.get(keyOf(i))||[])]));
    const loggedGroups=groups.map(g=>({...g,events:new Set(g.items.flatMap(i=>[...(usage.get(keyOf(i))||[])] )).size})).sort((a,b)=>b.events-a.events||ordered(a.name,b.name));
    const top=loggedGroups[0],knownCount=groups.reduce((n,g)=>n+g.items.length,0);
    const liked=population.filter(i=>i.favorite||i.rating!=null);
    preferences.push({module:MODULE_LABELS[module],records:population.length,linked:logged.length+"/"+population.length,sessions:sessions.size,
      leading:top?.events?top.name+": "+top.events+"/"+sessions.size+" logged sessions ("+pct(top.events,sessions.size)+"%); "+top.items.length+"/"+population.length+" records ("+pct(top.items.length,population.length)+"%)":"No linked category history",
      signals:liked.length+" rated or favorited; "+population.filter(i=>i.favorite).length+" favorites",
      categoryCompleteness:knownCount+"/"+population.length,unlogged:population.length-logged.length,
      interpretation:!sessions.size?"No recorded history; preference cannot be inferred":sessions.size<5?"Limited history; describe, do not infer preferences":"Compare logged share with record share; logs are not complete usage evidence"});
  }
  const decisions=[];
  const decision=(priority,category,finding,evidence,action,item)=>decisions.push({priority,category,finding,evidence,action,detailPath:item?.detailPath});
  for(const row of pipe.coverage){
    if(row.status==="Coverage gap")decision("1 · Review coverage","Coverage gap",row.name,row.evidence,"Verify classification and available pipes before interpreting this modeled gap.",row);
    if(row.status==="Uncertain")decision("2 · Verify evidence","Uncertain coverage",row.name,row.evidence,"Check blend classification, measurements, eligibility and missing records. Do not treat uncertainty as a gap.",row);
  }
  for(const lane of pipe.lanes){
    if(lane.status==="Specialization gap")decision("3 · Optional strategy","Specialization gap",lane.dimension+": "+lane.category,lane.covered+"/"+lane.blends+" blends have compatible pipes; no explicit category assignment. Leading candidate: "+lane.best,"Review whether a dedicated role is desirable; retaining general-purpose roles is valid.",lane.bestPipe);
    if(lane.status==="Designation mismatch")decision("2 · Verify evidence","Designation mismatch",lane.dimension+": "+lane.category,lane.designatedCoverage+"/"+lane.blends+" blends have a compatible designated pipe","Check the saved designations and scoring evidence; no automatic reassignment.",lane.bestPipe);
  }
  for(const row of diversity.filter(r=>r.missing))decision("2 · Verify evidence","Missing classification",row.module+" · "+row.dimension,row.missing+" records lack a known value","Complete recorded attributes where known before assessing diversity.");
  for(const row of overlaps)decision("3 · Optional strategy","Potential redundancy",row.records,row.evidence,"Review distinct roles, notes, provenance, favorites and logged history before changing records.",row);
  for(const row of diversity.filter(r=>r.knownCount>=4&&r.topShare>=60))decision("3 · Optional strategy","Diversity concentration",row.module+" · "+row.dimension,row.top,"Check whether concentration reflects your intended collection; breadth is a preference, not a deficiency.");
  for(const row of preferences.filter(r=>r.unlogged))decision("2 · Verify evidence","History coverage",row.module,row.unlogged+" records have no linked history","Reconcile existing logs where available; absence of a log does not imply non-use.");
  decisions.sort((a,b)=>ordered(a.priority,b.priority)||ordered(a.category,b.category)||ordered(a.finding,b.finding));
  return {items,pipe,diversity,overlaps,overlapAssessment,preferences,decisions,complete};
}

export function strategyInsights(a){
  const {coverage,lanes}=a.pipe;
  const gaps=coverage.filter(r=>r.status==="Coverage gap").length,unknown=coverage.filter(r=>r.status==="Uncertain").length;
  const specs=lanes.filter(r=>r.status==="Specialization gap").length;
  const concentrations=a.diversity.filter(r=>r.knownCount>=4&&r.topShare>=60).sort((a,b)=>b.topShare-a.topShare||b.topCount-a.topCount);
  const concentrated=concentrations.length;
  const out=[];
  if(coverage.length)out.push({title:"Functional coverage vs specialization",text:coverage.filter(r=>r.status==="Covered").length+" of "+coverage.length+" eligible stocked blends have a modeled compatible pipe; "+gaps+" modeled coverage gaps and "+unknown+" uncertain. "+specs+" family/cut categories have compatible coverage but no declared specialization. These are separate findings; a specialization gap is not a functional gap."+(gaps?" First coverage review: "+coverage.filter(r=>r.status==="Coverage gap").slice(0,3).map(r=>r.name).join(", ")+".":"")+(specs?" Optional designation review: "+lanes.filter(r=>r.status==="Specialization gap").slice(0,3).map(r=>r.category+" — "+r.best).join("; ")+".":"")});
  out.push({title:"Diversity and overlap",text:concentrated+" measured dimensions are concentrated (60% or more in one category, at least four known records); "+a.overlaps.length+" candidate overlap groups or pairs were identified. Neither is inherently a problem; preferences and provenance may explain them."+(concentrations.length?" Most concentrated: "+concentrations.slice(0,3).map(r=>r.module+" / "+r.dimension+" — "+r.top).join("; ")+".":"")+(a.overlaps.length?" First overlap to review: "+a.overlaps[0].records+".":"")});
  if(a.overlapAssessment.length)out.push({title:"Overlap assessment limits",text:a.overlapAssessment.map(r=>r.module+": "+r.eligible+"/"+r.total+" records had the required attributes").join("; ")+". No flagged overlap does not establish that all records are distinct."});
  const sessions=a.preferences.filter(r=>r.sessions>0).length;
  out.push({title:"Recorded practice and preferences",text:sessions+" of "+a.preferences.length+" represented record types have linked session history. Compare the category shares and favorite/rating indicators, not consumption quantities; no linked log does not establish non-use."+(sessions?" Observed leading categories: "+a.preferences.filter(r=>r.sessions).map(r=>r.module+" — "+r.leading).join("; ")+".":"")});
  return out;
}

export const STRATEGY_REPORT={
  id:"strategy",order:21,group:"Strategy",title:"Collection Strategy & Optimization",
  description:"Separate functional gaps, specialization, diversity, overlap and recorded preferences; prioritize evidence-based collection decisions.",
  compute(ctx){
    const a=buildCollectionStrategy(ctx,{complete:!ctx.data?.isError&&!ctx.data?.isLoading&&!ctx.data?.strategyPreview});
    if(!a.items.length)return {empty:"No active, in-stock collection records match these filters."};
    const {coverage,lanes}=a.pipe;
    const gap=coverage.filter(r=>r.status==="Coverage gap"),unknown=coverage.filter(r=>r.status==="Uncertain"),covered=coverage.filter(r=>r.status==="Covered"),spec=lanes.filter(r=>r.status==="Specialization gap");
    const excluded=ctx.items.length-a.items.length;
    const categories=new Set(),shortlist=[];
    for(const d of a.decisions)if(!categories.has(d.category)){categories.add(d.category);shortlist.push(d);}
    const executive=[...shortlist.slice(0,6)];
    if(executive.length<6)executive.push(...a.decisions.filter(d=>!executive.includes(d)).slice(0,6-executive.length));
    return {
      kpis:[
        {label:"Active records analyzed",value:a.items.length,sub:excluded+" other records outside active stock scope"},
        {label:"Modeled coverage gaps",value:coverage.length?gap.length:"Not evaluated",sub:coverage.length?unknown.length+" uncertain · "+covered.length+" covered":"Pipe/tobacco analysis only"},
        {label:"Specialization gaps",value:coverage.length?spec.length:"Not evaluated",sub:"Optional category designation, not missing compatibility"},
        {label:"Potential overlaps",value:a.overlaps.length,sub:"Candidate pairs/profile groups, not duplicates"},
        {label:"Concentrated dimensions",value:a.diversity.filter(r=>r.knownCount>=4&&r.topShare>=60).length,sub:"Descriptive, not a deficiency"},
      ],
      insights:strategyInsights(a),
      recommendations:executive.map(d=>({title:d.priority+": "+d.finding,text:d.category+" — "+d.evidence+". "+d.action})),
      charts:coverage.length?[{id:"strategy-coverage",type:"bar",title:"Modeled coverage of eligible stocked blends",data:[{name:"Covered",value:covered.length},{name:"Coverage gap",value:gap.length},{name:"Uncertain",value:unknown.length}],drillIds:{"Covered":covered.map(r=>r.id),"Coverage gap":gap.map(r=>r.id),"Uncertain":unknown.map(r=>r.id)}}]:[],
      tables:[
        table("strategy-decisions","Prioritized decision register",[["finding","Finding"],["priority","Priority"],["category","Type"],["evidence","Evidence"],["action","Decision / review"]],a.decisions,"Priority 1: modeled functional gap; 2: verify evidence; 3: optional collection strategy. Nothing is changed automatically."),
        table("strategy-coverage-detail","Functional coverage by owned blend",[["name","Blend"],["category","Family"],["cut","Cut"],["status","Assessment"],["compatibleCount","Compatible"],["strongCount","Strong"],["best","Best modeled score"],["evidence","Evidence"]],coverage,"Compatible ≥6/10, strong ≥8/10; confidence ≥0.6/1 for classification. All eligible pipe scores are considered. No active pipe means a gap only in the selected records."),
        strategyDesignationTable(a.pipe,{goal:ctx.userProfile?.specialization_goal,userProfile:ctx.userProfile,complete:a.complete}),
        table("strategy-specialization","Specialization by family and cut",[["category","Category"],["dimension","Dimension"],["status","Assessment"],["blends","Blends"],["covered","Covered"],["designated","Designated pipes"],["designatedCoverage","Covered by designation"],["designatedNames","Recorded designations"],["best","Leading compatible candidate"]],lanes,"A specialization gap requires every eligible blend in the category to have reliable modeled coverage and no explicit category dedication. Flake includes broken flake/navy flake; English/Balkan, Latakia and Oriental/Turkish are grouped as a family; aromatic intensity designations count toward the aromatic family. Exact blend dedication does not imply category dedication. Cut designations are recorded intent, not a separate scoring rule."),
        table("strategy-diversity","Collection diversity and concentration",[["module","Record type"],["dimension","Dimension"],["recorded","Known / total"],["distinct","Distinct"],["top","Largest known group"],["rare","Single-record categories"],["interpretation","Interpretation"]],a.diversity,"Singletons describe breadth within owned records; absent categories cannot be inferred without an explicit reference universe."),
        table("strategy-overlap-evidence","Overlap assessment coverage",[["module","Record type"],["eligible","Eligible records"],["total","Active records"],["detail","Evidence available"]],a.overlapAssessment,"Missing profile fields or measurements prevent an overlap conclusion; absence of a candidate is not proof of uniqueness."),
        table("strategy-overlap","Potential redundancy and profile overlap",[["records","Records"],["module","Record type"],["evidence","Similarity evidence"],["history","Recorded distinctions / history"]],a.overlaps,"Pipes require same recorded shape/material, chamber diameter within 2 mm, depth within 5 mm, and ≥75% overlap with at least two reliable compatible blends. Other modules use fully recorded matching profiles; these are not duplicate identities."),
        table("strategy-preferences","Recorded preferences and history alignment",[["module","Record type"],["records","Records"],["linked","With linked logs"],["sessions","Distinct sessions"],["leading","Leading logged category vs record share"],["signals","Personal indicators"],["interpretation","Interpretation"]],a.preferences,"One event can touch a pipe and a blend. Counts are separate per record type, never summed across modules."),
      ],
      disclosures:[
        "Results are based on selected active, positive-stock consumable records and active pipes; retired, excluded-from-model, unavailable or unknown-stock records cannot establish modeled coverage. "+ctx.items.filter(i=>i.module==="pipe"||i.module==="tobacco").filter(i=>!(i.module==="pipe"?a.pipe.pipes:a.pipe.blends).some(p=>p.id===i.id)).length+" selected pipe/blend records are outside the modeled matrix.",
        "Compatibility is a model estimate, not a verified physical outcome or a recommendation to consume or acquire anything. Thresholds are reporting conventions; unknown or low-confidence evidence is separate from a modeled gap.",
        "Diversity is descriptive, not a universal target. Similar records may have intentional roles, sentimental significance, provenance or different characteristics not captured here. Distinct records, not physical units, are counted.",
        ...(!a.complete?["Incomplete collection input: findings are provisional; no missing coverage or specialization can be established from partial data."]:[]),
      ],
    };
  }
};
