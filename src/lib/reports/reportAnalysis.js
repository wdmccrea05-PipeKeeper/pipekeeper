import { buildCollectionStrategy, strategyInsights } from "./collectionStrategy";
import { MODULE_LABELS, countBy, percent, average, round } from "./reportModel";

const coverage = (count,total) => count+" of "+total+" ("+percent(count,total)+"%)";
const add = (array,title,text)=>array.push({title,text});

/** Report-specific interpretation, grounded in the same filtered records and evidence. */
export function enrichReport(id, body, ctx) {
  const items=ctx.items||[], n=items.length;
  const insights=[...(body.insights||[])], recommendations=[...(body.recommendations||[])];
  const missing=(test)=>items.filter(test);
  const action=(title,text)=>add(recommendations,title,text);
  const finding=(title,text)=>add(insights,title,text);
  const documented=missing(i=>i.completeness>=50).length;
  const used=new Set((ctx.usage||[]).map(e=>e.module+":"+e.itemId));
  const tables=body.tables||[];
  const table=key=>tables.find(t=>t.id===key)?.rows||[];
  switch(id) {
    case "overview": {
      const unrated=missing(i=>i.rating==null).length, unassigned=missing(i=>!i.storageId).length;
      finding("Record quality",coverage(documented,n)+" records have at least half of the documentation fields; "+unassigned+" lack a storage assignment and "+unrated+" have no personal rating recorded.");
      if(n-documented) action("Complete the least documented records","Review the "+(n-documented)+" records with fewer than half of their documentation fields. Add existing receipts, notes or photos where available.");
      break;
    }
    case "composition":
    case "characteristics": {
      const counts=countBy(items,i=>i.moduleLabel+" / "+(i.category||"Unclassified"));
      const singles=counts.filter(x=>x.value===1).length;
      finding("Breadth and concentration",counts.length+" module/category groups are represented; "+singles+" contain a single record. "+(counts[0]?counts[0].name+" is the largest group ("+coverage(counts[0].value,n)+").":""));
      const unknown=missing(i=>!i.category||/unknown|unclassified/i.test(i.category)).length;
      if(unknown) action("Resolve classification gaps","Review "+unknown+" unclassified or unknown categories before comparing composition.");
      break;
    }
    case "specialization": {
      const strategy=buildCollectionStrategy(ctx,{complete:!ctx.data?.isError&&!ctx.data?.isLoading});
      const summary=strategyInsights(strategy).find(i=>i.title==="Functional coverage vs specialization");
      if(summary) insights.unshift(summary);
      const lanes=strategy.pipe.lanes;
      if(lanes.length) tables.push({id:"strategy-gap-types",title:"Coverage vs specialization — decision assessment",columns:[{key:"category",label:"Category"},{key:"dimension",label:"Dimension"},{key:"status",label:"Assessment"},{key:"covered",label:"Covered blends"},{key:"blends",label:"Eligible blends"},{key:"designated",label:"Designated pipes"},{key:"best",label:"Leading compatible candidate"}],rows:lanes,note:"Compatible ≥6/10 with confidence ≥0.6/1, distinct from the strong-fit 8/10 figures above. Full decision register: Collection Strategy & Optimization."});
      for(const row of strategy.decisions.filter(d=>d.category==="Specialization gap"||d.category==="Coverage gap"||d.category==="Designation mismatch").slice(0,5))action(row.category+": "+row.finding,row.evidence+". "+row.action);
      break;
    }
    case "pairing": {
      const rows=ctx.pairing?.pairingChart||[];
      const evaluated=rows.filter(row=>row.matches?.length);
      const strong=evaluated.filter(row=>row.matches[0].score>=8);
      finding("Coverage behind the displayed ranking",coverage(strong.length,evaluated.length)+" evaluated pipes have a best displayed score of at least 8/10; "+(evaluated.length-strong.length)+" do not. "+(items.filter(i=>i.module==="pipe").length-evaluated.length)+" pipes were not evaluated.");
      if(evaluated.length>strong.length) action("Review lower-confidence relationships","Verify recorded blend family, cut, pipe designation and chamber geometry for the flagged pipes before interpreting their scores.");
      break;
    }
    case "preferences": {
      finding("History coverage",coverage(used.size,n)+" collection records have a linked history event; the remainder have no linked history in the loaded records.");
      action("Reconcile historical records","Use the listed records and dates to verify any incomplete or unlinked historical entries. Lack of a log is not evidence of non-use.");
      break;
    }
    case "discovery": {
      const unique=countBy(items,i=>i.moduleLabel+" / "+(i.maker||"Unspecified")+" / "+(i.category||"Unclassified")).filter(row=>row.value===1);
      finding("Distinctive records",unique.length+" module/maker/category combinations are represented by exactly one record. These are descriptive distinctions, not acquisition gaps.");
      action("Review distinctive records","Verify maker, category and tags for the specific records flagged in the report.");
      const strategy=buildCollectionStrategy(ctx,{complete:!ctx.data?.isError&&!ctx.data?.isLoading});
      insights.push(...strategyInsights(strategy).filter(i=>i.title==="Diversity and overlap"||i.title==="Functional coverage vs specialization"));
      for(const row of strategy.decisions.filter(d=>d.category==="Potential redundancy"||d.category==="Diversity concentration").slice(0,4))action(row.category+": "+row.finding,row.evidence+". "+row.action);
      break;
    }
    case "overlooked": {
      const unlinked=missing(i=>!used.has(i.module+":"+i.id)).length;
      finding("Coverage limitation",coverage(unlinked,n)+" records have no linked history. The absence of a log alone cannot establish whether an item was used.");
      action("Reconcile existing records","Review the listed documentation gaps and reconcile historical records if available.");
      break;
    }
    case "documentation": {
      const fields=Object.keys(items[0]?.docFlags||{});
      const missingFields=fields.map(key=>({key,count:missing(i=>!i.docFlags?.[key]).length})).sort((a,b)=>b.count-a.count);
      if(missingFields[0]?.count) action("Prioritize documentation by impact",missingFields.slice(0,3).map(row=>row.key+": "+row.count+" missing").join("; ")+". Verify which fields are relevant to each record before editing.");
      finding("Depth",coverage(documented,n)+" records meet or exceed 50% of the seven tracked documentation fields.");
      break;
    }
    case "health": {
      const unknown=missing(i=>!i.condition||/^unknown$/i.test(i.condition)).length;
      finding("Inspection coverage",coverage(n-unknown,n)+" records have a condition other than unknown. Missing condition is not evidence of good condition.");
      if(unknown) action("Document unknown condition","Review condition for "+unknown+" records and add observations if known.");
      if(table("concerning").length) action("Review recorded condition concerns","Check the listed records and confirm the recorded condition or notes are current.");
      break;
    }
    case "aging": {
      const eligible=items.filter(i=>["tobacco","cigar","wine"].includes(i.module));
      const known=eligible.filter(i=>i.ageMonths!=null).length;
      finding("Age evidence",coverage(known,eligible.length)+" age-relevant records have a calculable age or cellar period. An age alone does not establish physical condition.");
      if(known<eligible.length) action("Complete date evidence","Verify missing cellar, rest or vintage dates in existing records.");
      break;
    }
    case "storage": {
      const lacking=missing(i=>!i.storageId).length;
      finding("Assignment coverage",coverage(n-lacking,n)+" records are linked to a stored location. This is a record assignment measure, not physical capacity.");
      if(lacking) action("Reconcile locations","Assign known existing locations to the "+lacking+" unassigned records.");
      break;
    }
    case "makers": {
      const unknown=missing(i=>!i.maker||/^unknown$/i.test(i.maker)).length;
      finding("Producer metadata",coverage(n-unknown,n)+" records have an identified maker or producer. Compare rating averages alongside their sample sizes.");
      if(unknown) action("Verify maker names","Review "+unknown+" records without a reliable maker or producer.");
      break;
    }
    case "ratings": {
      const rated=items.filter(i=>Number.isFinite(i.rating));
      finding("Rating evidence",coverage(rated.length,n)+" records have numeric record ratings. Averages based on a single rating should not be treated as stable preferences.");
      action("Interpret ratings with sample size","Compare category and module counts with their averages; leave unrated records unrated rather than replacing missing scores with zero.");
      break;
    }
    case "acquisition": {
      const dates=missing(i=>!i.acquiredAt).length;
      finding("Date evidence",coverage(n-dates,n)+" records have an explicit acquisition date; record creation dates are a separate fallback and do not prove acquisition timing.");
      if(dates) action("Reconcile acquisition history","Verify the "+dates+" missing acquisition dates against existing receipts or notes.");
      break;
    }
    case "insurance": {
      const noFigure=table("schedule").filter(r=>!r.cost&&!r.estimate&&!r.appraisal&&!r.replacement).length;
      const noDocs=table("schedule").filter(r=>!r.documents).length;
      finding("Evidence gaps",noFigure+" records have no recorded monetary figure and "+noDocs+" lack attached documents. Figures and evidence should be reviewed separately.");
      const scarceGaps=table("scarcity").filter(r=>!r.appraisalDocuments||!r.photos).length;
      if(scarceGaps) action("Protect irreplaceable records", "Review the "+scarceGaps+" limited or unique pipes missing an appraisal attachment or photograph. Preserve edition marks and provenance; scarcity alone is not a valuation.");
      if(noFigure||noDocs) action("Prioritize evidence gaps","Check the schedule for missing figures or documents and attach existing records where available; do not treat estimates as appraisals.");
      break;
    }
    case "annual": {
      const year=Number(ctx.filters?.year)||new Date(ctx.generatedAt).getFullYear();
      const prior=items.filter(i=>new Date(i.acquiredAt||i.createdAt||0).getFullYear()===year-1).length;
      const current=items.filter(i=>new Date(i.acquiredAt||i.createdAt||0).getFullYear()===year).length;
      finding("Year comparison",current+" acquisitions/record additions in "+year+" versus "+prior+" in "+(year-1)+" within the selected records. This is not a reconstructed historical inventory.");
      if(n-documented) action("Review year-end documentation","Use the incomplete records in the review to reconcile available notes and evidence.");
      break;
    }
    case "cross-collection": {
      const counts=countBy(items,i=>i.moduleLabel);
      finding("Comparison base",counts.map(row=>row.name+": "+row.value+" records").join("; ")+". The modules have different inventory units, so comparison is by records and recorded characteristics.");
      action("Compare like with like","Review documentation and category coverage in each module before drawing conclusions from shared tags or ratings.");
      break;
    }
    case "valuation-history": {
      const entries=ctx.sources.valuations||[], records=new Set(entries.map(e=>e.record_entity+":"+e.record_id));
      finding("Evidence depth",entries.length+" entries refer to "+records.size+" distinct records. Repeated valuations are historical evidence, not additive current collection value.");
      action("Review valuation evidence","Compare like-for-like valuation kinds, dates and currencies. Confirm the most recent supported figure and preserve older entries as history.");
      break;
    }
    case "custom-curator":
      action("Follow the evidence","Open the supporting records and follow the report's stated scope. Confirm missing or ambiguous data before editing.");
      break;
    default: break;
  }
  return {...body,insights,recommendations,disclosures:[...(body.disclosures||[]),"Collection-record date filters apply to acquisition/creation date; linked historical records are all-time unless the report explicitly selects a year. Counts represent recorded evidence, not independently verified facts."]};
}
