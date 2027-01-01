import { familyOf } from '@/lib/curator/specializationReview';
import { describeCatalogPreferences,pipePreferenceEvidence,recordedBlendCharacteristics } from "@/lib/collection/pipeCatalogPreferences";
import { pipeCatalogProfile, catalogDesignations, catalogOverlap } from "@/lib/collection/pipeCatalogProfile";
import { analyzeBlendCoverage } from "./blendCoverage";
import { percent, round } from "./reportModel";

const label = value => String(value || "").replace(/\b\w/g, char => char.toUpperCase());
const keyOf = item => item.id;
const pipeRow = item => ({ id: item.id, module: item.module, detailPath: item.detailPath, name: item.name, maker: item.maker, shape: item.category });
const col = (key, label, format) => ({ key, label, ...(format ? { format, align: "right" } : {}) });

/** Report current designations separately from modeled compatibility and logged experience. */
export function analyzeSpecializations(ctx) {
  const pipes = ctx.items.filter(item => item.module === "pipe");
  const blends = ctx.items.filter(item => item.module === "tobacco");
  if (!pipes.length) return { empty: "No pipes match the current filters." };
  const matrix = new Map((ctx.pairing?.pairingChart || []).map(row => [row.pipeId || row.id, row]));
  const blendNames = new Map(blends.map(blend => [blend.id, blend.name]));
  const logMap = new Map();
  const seen = new Set();
  for (const event of ctx.usage || []) {
    if (event.module !== "pipe") continue;
    const key = event.itemId + ":" + event.sessionKey;
    if (seen.has(key)) continue;
    seen.add(key);
    const row = logMap.get(event.itemId) || { count: 0, last: null };
    row.count++;
    if (event.date && (!row.last || event.date > row.last)) row.last = event.date;
    logMap.set(event.itemId, row);
  }
  const logs = ctx.sources.smokingLogs || [];
  const pairCounts = new Map();
  const observed = new Map();
  const observedKeys = new Set();
  for (const log of logs) {
    if (!log.pipe_id || !log.blend_id || !blendNames.has(log.blend_id)) continue;
    const key = log.pipe_id + ":" + log.blend_id;
    const eventKey = log.id || key + ":" + log.date;
    if (observedKeys.has(eventKey)) continue;
    observedKeys.add(eventKey);
    pairCounts.set(key, (pairCounts.get(key) || 0) + 1);
    const list = observed.get(log.pipe_id) || new Set();
    list.add(log.blend_id);
    observed.set(log.pipe_id, list);
  }
  const rawById = new Map((ctx.data?.pipes || []).map(p=>[p.id,p]));
  const rawPipes = pipes.map(p=>rawById.get(p.id) || {...p,shape:p.category,focus:p.specialization});
  const overlapDetails = catalogOverlap(rawPipes, 10001);
  const overlapCapped = overlapDetails.length > 10000;
  const overlapRows = overlapDetails.slice(0,10000).map(c=>({name:c.a.name+" / "+c.b.name, overlap:c.overlap.join(", "), status:c.status, differences:c.differences.join("; ") || "None established", missing:c.missing.join(", ") || "None"}));
  const groups = new Map();
  const rows = pipes.map(pipe => {
    const raw = rawById.get(pipe.id) || {...pipe,shape:pipe.category,focus:pipe.specialization};
    const profile = pipeCatalogProfile(raw);
    const focus = catalogDesignations(raw).map(d=>d.key);
    const pairing = matrix.get(keyOf(pipe));
    const matches = pairing?.matches || [];
    const strong = matches.filter(match => match.score >= 8);
    const history = logMap.get(pipe.id);
    const comparable = matches.length > 0;
    for (const key of focus) {
      const entry = groups.get(key) || { ids: [], names: [], covered: 0, evaluated: 0, strongBlends: new Set(), best: [], logs: 0 };
      entry.ids.push(pipe.id); entry.names.push(pipe.name);
      if (comparable) { entry.evaluated++; entry.best.push(matches[0].score); }
      if (strong.length) entry.covered++;
      strong.forEach(match => entry.strongBlends.add(match.blendId));
      entry.logs += history?.count || 0;
      groups.set(key, entry);
    }
    return {
      ...pipeRow(pipe), focus: focus.map(label).join(", ") || "Not recorded", focusCount: focus.length, physical: [profile.description,...pipePreferenceEvidence(raw,ctx.userProfile||{})].join("; "), completeness: profile.completeness, aliases: profile.designations.filter(d=>d.aliases.length>1).map(d=>d.aliases.join(" / ")).join("; ") || "None",
      sessions: history?.count || 0, last: history?.last || null,
      evaluated: matches.length, strong: comparable ? strong.length : null, bestScore: comparable ? matches[0].score : null,
      topMatches: matches.slice(0, 5).map(match => match.blendName + " (" + match.score.toFixed(1) + "/10" + (match.confidence != null ? ", "+Math.round(match.confidence*100)+"% confidence" : "") + ")").join("; ") || "Not evaluated",
      observedBlends: [...(observed.get(pipe.id) || [])].sort((a,b) => (pairCounts.get(pipe.id+":"+b)||0)-(pairCounts.get(pipe.id+":"+a)||0)).map(id => blendNames.get(id) + " (" + pairCounts.get(pipe.id+":"+id) + ")").join("; ") || "No linked logs",
      status: !focus.length ? "Review designation" : !comparable ? "Insufficient eligible data" : strong.length ? "Strong modeled coverage" : "Review modeled fit",
    };
  }).sort((a,b) => a.name.localeCompare(b.name));
  const specialized = rows.filter(row => row.focusCount);
  const unspecialized = rows.filter(row => !row.focusCount);
  const evaluated = rows.filter(row => row.evaluated);
  const supported = evaluated.filter(row => row.strong > 0);
  const noStrong = evaluated.filter(row => row.strong === 0);
  const multiple = specialized.filter(row => row.focusCount > 1);
  const logged = rows.filter(row => row.sessions);
  const groupRows = [...groups].map(([key, entry]) => ({
    name: label(key), pipes: entry.ids.length, share: percent(entry.ids.length, pipes.length),
    pipeNames: entry.names.sort().join(", "), evaluated: entry.evaluated, covered: entry.covered,
    strongBlends: entry.evaluated ? entry.strongBlends.size : null,
    meanBest: entry.best.length ? round(entry.best.reduce((a,b)=>a+b,0)/entry.best.length, 1) : null,
    sessions: entry.logs, ids: entry.ids,
  })).sort((a,b)=>b.pipes-a.pipes || a.name.localeCompare(b.name));
  const rawBlendById = new Map((ctx.data?.blends || []).map(b=>[b.id,b]));
  const blendProfileRows=blends.map(b=>({name:b.name,characteristics:recordedBlendCharacteristics(rawBlendById.get(b.id)||{}).join("; ")||"Not recorded"}));
  const blendRows = (ctx.pairing?.blendRows || []).map(row => ({
    id: row.blendId, module: "tobacco", detailPath: "/TobaccoDetail?id=" + encodeURIComponent(row.blendId),
    name: row.name, family: familyOf(rawBlendById.get(row.blendId)||{blend_type:row.type}) || "Unclassified", best: row.bestPipeName, score: row.score,
  }));
  // Compare recorded contents against modeled coverage independently by blend family and cut.
  const bestByBlend = new Map(blendRows.map(row=>[row.id,row]));
  const breakdown = new Map();
  for (const blend of blends) {
    const best = bestByBlend.get(blend.id);
    for (const [dimension,value] of [["Canonical family",familyOf(rawBlendById.get(blend.id)||{blend_type:blend.category})],["Cut",blend.subCategory]]) {
      const name=value||"Not recorded",key=dimension+":"+name;
      const row=breakdown.get(key)||{dimension,name,records:0,stocked:0,ounces:0,evaluated:0,strong:0,scores:[]};
      row.records++; row.ounces+=blend.quantity||0;
      if(blend.quantity>0)row.stocked++;
      if(best){row.evaluated++;row.scores.push(best.score);if(best.score>=8)row.strong++;}
      breakdown.set(key,row);
    }
  }
  const cellarRows=[...breakdown.values()].map(row=>({...row,ounces:round(row.ounces,1),meanBest:row.scores.length?round(row.scores.reduce((a,b)=>a+b,0)/row.scores.length,1):null})).sort((a,b)=>a.dimension.localeCompare(b.dimension)||b.records-a.records||a.name.localeCompare(b.name));
  const weakBlends = blendRows.filter(row => row.score < 8);
  const changeRows = (ctx.sources.collectionActivity || []).filter(entry => entry.event_type === "specialization_changed" && pipes.some(pipe => pipe.id === entry.record_id))
    .sort((a,b) => String(b.occurred_at).localeCompare(String(a.occurred_at)))
    .map(entry => ({ name: entry.record_name, at: entry.occurred_at, change: entry.summary, detail: entry.detail }));
  const blendCoverage=analyzeBlendCoverage(ctx);
  return {
    kpis: [
      { label: "Pipes with a specialization", value: specialized.length, sub: percent(specialized.length,pipes.length)+"% of "+pipes.length+" pipes" },
      { label: "Without a designation", value: unspecialized.length },
      { label: "Distinct designations", value: groups.size, sub: multiple.length+" multi-designation pipes" },
      { label: "Blend records in scope", value: blends.length, sub: blendRows.length+" evaluated against eligible pipes" },
      { label: "Pipes with strong modeled coverage", value: supported.length, sub: evaluated.length+" evaluated; "+(pipes.length-evaluated.length)+" not evaluated" },
      { label: "Pipes with linked usage history", value: logged.length, sub: percent(logged.length,pipes.length)+"% of pipes" },
    ],
    charts: [
      { id: "specializations", type: "bar", title: "Pipes per designation (overlap allowed)", data: groupRows.map(row=>({name:row.name,value:row.pipes})), drillIds: Object.fromEntries(groupRows.map(row=>[row.name,row.ids])) },
      { id: "coverage", type: "bar", title: "Modeled cellar coverage by pipe", data: [{name:"Strong fit",value:supported.length},{name:"No strong fit",value:noStrong.length},{name:"Not evaluated",value:pipes.length-evaluated.length}], drillIds: {"Strong fit":supported.map(keyOf),"No strong fit":noStrong.map(keyOf),"Not evaluated":rows.filter(row=>!row.evaluated).map(keyOf)} },
    ],
    tables: [
      ...(blendCoverage.tables||[]).filter(t=>["strategy-role-review","underrepresented-blends","ranking-concentration","identical-top-three","identical-top-five","near-overlap","catalog-evidence-review","balancing-review","goal-alternatives","coverage-scenarios"].includes(t.id)),
      { id: "designations", title: "Designation coverage and concentration", columns:[col("name","Designation"),col("pipes","Pipes","number"),col("share","Share of pipes","percent"),col("evaluated","Evaluated","number"),col("covered","Strong fit pipes","number"),col("strongBlends","Unique strong blends","number"),col("meanBest","Mean best /10","number")], rows:groupRows, note:"Counts overlap for multi-designation pipes. Compatibility is calculated for each entire pipe, not independently for each tag." },
      { id: "pipe-detail", title: "Every pipe: designation and logged history", columns:[col("name","Pipe"),col("maker","Maker"),col("shape","Shape"),col("focus","Designation"),col("physical","Recorded physical profile"),col("completeness","Measurement coverage"),col("aliases","Grouped equivalent labels"),col("sessions","Logs","number"),col("last","Last logged","date")], rows },
      { id: "physical-overlap", title: "Shared labels: physical differentiation", columns:[col("name","Pipe records"),col("overlap","Shared labels"),col("status","Assessment"),col("differences","Recorded differences"),col("missing","Unavailable comparison fields")], rows:overlapRows, note:"Similar catalog labels do not prove physical redundancy; no missing data is imputed."+(overlapCapped?" Pair-detail output is limited to the first 10,000 shared-label comparisons; designation totals and pipe records still cover the full inventory.":"") },
      { id: "pipe-coverage", title: "Every pipe: modeled cellar coverage", columns:[col("name","Pipe"),col("evaluated","Pairs scored","number"),col("strong","Strong blends","number"),col("bestScore","Best /10","number"),col("status","Review status")], rows },
      { id: "pipe-matches", title: "Modeled relationships and observed pair history", columns:[col("name","Pipe"),col("topMatches","Top 5 modeled fits"),col("observedBlends","Previously logged owned blends (count)")], rows:rows.filter(row=>row.evaluated || row.observedBlends!=="No linked logs"), note:"Modeled scores are estimates, not observed preferences. Confidence describes record completeness, not certainty of fit. Logged counts cover linked in-scope blend records only." },
      { id: "blend-properties", title: "Recorded blend properties", columns:[col("name","Blend record"),col("characteristics","Recorded family, cut, components, condition and treatment")], rows:blendProfileRows, note:"Documented characteristics are not a prediction of actual combustion behavior." },
      { id: "cellar-composition", title: "Cellar family and cut coverage", columns:[col("dimension","Dimension"),col("name","Classification"),col("records","Records","number"),col("stocked","Positive stock","number"),col("ounces","Owned oz","number"),col("evaluated","Evaluated","number"),col("strong","Strong fit","number"),col("meanBest","Mean best /10","number")], rows:cellarRows, note:"Family uses the canonical analytical classification; original recorded properties are shown separately. A blend is represented once in each dimension. Zero or unknown inventory and excluded records are not scored; unknown best scores are blank." },
      { id: "cellar-gaps", title: "Eligible blend records without a strong modeled pipe fit", columns:[col("name","Blend"),col("family","Family"),col("best","Best modeled pipe"),col("score","Score /10","number")], rows:weakBlends, note:"A low score is a reason to verify classification or measurements; it does not establish a need for another pipe." },
      { id: "unspecialized", title: "Pipes without a specialization", columns:[col("name","Pipe"),col("maker","Maker"),col("shape","Shape"),col("sessions","Linked logs","number")], rows:unspecialized },
      { id: "changes", title: "Recorded specialization changes", columns:[col("name","Pipe"),col("at","Date","date"),col("change","Change"),col("detail","Recorded detail")], rows:changeRows },
    ],
    insights: [
      ...(blendCoverage.insights||[]),
      { title:"Explicit collector preferences", text:describeCatalogPreferences(ctx.userProfile||{}).join("; ") || "No explicit preferences recorded." },
      { title:"Designation coverage", text:specialized.length+" of "+pipes.length+" pipes have a recorded designation; "+multiple.length+" have more than one. The collection has "+groups.size+" distinct designation(s) across "+specialized.reduce((sum,row)=>sum+row.focusCount,0)+" assignment(s)." },
      { title:"Concentration", text:groupRows.length ? groupRows[0].name+" appears on "+groupRows[0].pipes+" pipe(s) ("+groupRows[0].share+"%). "+groupRows.filter(row=>row.pipes===1).length+" designations appear on just one pipe. Overlap alone does not imply redundancy." : "No designation distribution can be established." },
      { title:"Cellar alignment", text:evaluated.length ? supported.length+" of "+evaluated.length+" evaluated pipes have at least one modeled score of 8/10 or higher; "+noStrong.length+" do not. "+weakBlends.length+" of "+blendRows.length+" eligible blend records have no strong modeled pipe fit." : "No eligible pipe/blend pairs could be evaluated; coverage is unknown, not zero." },
      { title:"Observed history", text:logged.length+" of "+pipes.length+" pipes have linked historical logs. "+(pipes.length-logged.length)+" have no linked log in the loaded history; this does not establish actual non-use." },
    ],
    recommendations: [
      ...(unspecialized.length ? [{title:"Review unclassified records",text:"Check the "+unspecialized.length+" unassigned pipe records against existing notes and historical logs before changing a designation."}] : []),
      ...(noStrong.length || weakBlends.length ? [{title:"Verify compatibility inputs",text:"Review the flagged pipe and blend records for accurate designations, family, cut and chamber measurements. Confirm any changes manually."}] : []),
      ...(pipes.length-logged.length ? [{title:"Improve historical evidence",text:"Reconcile missing or unlinked historical records if available. Treat modeled scores separately from observed history."}] : []),
      ...(evaluated.length < pipes.length ? [{title:"Check analysis eligibility",text:"Review archived, excluded or unknown inventory records and the current filters before interpreting uncovered designations."}] : []),
    ],
    disclosures:["Designations describe documented classification, not prescribed use. Scores are canonical 0–10 estimates using the whole pipe profile and active, non-excluded blend records with positive recorded inventory. Strong coverage uses an 8/10 reporting threshold; it is not an acquisition or consumption recommendation."],
  };
}
