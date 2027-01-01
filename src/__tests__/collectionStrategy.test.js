import { describe,expect,it,vi } from "vitest";
import { buildCollectionStrategy, STRATEGY_THRESHOLDS, strategyDesignationReview } from "@/lib/reports/collectionStrategy";
import { analyzeBlendCoverage } from "@/lib/reports/blendCoverage";
import { buildReportContext,runReport } from "@/lib/reports/reportCatalog";
import { DEFAULT_FILTERS } from "@/lib/reports/reportModel";
import { buildReportCsv,createReportPdf } from "@/lib/reports/reportExport";
import { detectReportRequest,buildConversationalReport } from "@/lib/curator/curatorGrounding";
import { detectReportingRequest,explainReport } from "@/lib/curator/curatorReporting";
import { loadStrategyRecords } from "@/lib/reports/strategyData";

const rawPipe=(id,focus=[],extra={})=>({id,name:"Pipe "+id,maker:"Acme",shape:"Billiard",bowl_material:"Briar",bowl_diameter_mm:19,bowl_depth_mm:40,focus,...extra});
const rawBlend=(id,extra={})=>({id,name:"Blend "+id,manufacturer:"Maker",blend_type:"Virginia",cut:"Flake",strength:"Medium",bulk_total_quantity_oz:2,...extra});
const data={pipes:[rawPipe("p1",["Virginia"]),rawPipe("p2")],blends:[rawBlend("b1"),rawBlend("b2",{cut:"Broken Flake"}),rawBlend("b3",{blend_type:"English",cut:"Ribbon"}),rawBlend("b4",{blend_type:"Burley",cut:"Plug"})]};
const matrixRow=(pipeId,scores)=>({pipeId,matches:Object.entries(scores).map(([blendId,[score,confidence]])=>({blendId,score,confidence}))});
const matrix={pairingChart:[matrixRow("p1",{b1:[7.2,.9],b2:[8.3,.9],b3:[4.2,.9],b4:[4,.2]}),matrixRow("p2",{b1:[7,.9],b2:[8,.9],b3:[4.1,.9],b4:[3,.9]})]};
const context=(d=data,pairing=matrix)=>buildReportContext({data:d,pairing});
const analyze=(d=data,pairing=matrix)=>buildCollectionStrategy(context(d,pairing));
const find=(a,id)=>a.pipe.coverage.find(r=>r.id===id);

describe("collection strategy decision intelligence",()=>{
  it("distinguishes compatible, strong, true modeled gaps and low-confidence unknowns",()=>{
    const a=analyze();
    expect(find(a,"b1")).toMatchObject({status:"Covered",compatibleCount:2,strongCount:0});
    expect(find(a,"b2")).toMatchObject({status:"Covered",strongCount:2});
    expect(find(a,"b3")).toMatchObject({status:"Coverage gap",compatibleCount:0});
    expect(find(a,"b4")).toMatchObject({status:"Uncertain"});
    expect(a.pipe.lanes.find(l=>l.dimension==="Cut"&&l.category==="Flake family")).toMatchObject({status:"Specialization gap",covered:2,designated:0});
    expect(a.pipe.lanes.find(l=>l.dimension==="Family"&&l.category==="virginia")).toMatchObject({status:"Documented coverage",designated:1});
    expect(a.decisions[0]).toMatchObject({category:"Coverage gap",finding:"Blend b3"});
    expect(a.decisions.find(d=>d.category==="Specialization gap").priority).toMatch(/^3/);
  });
  it("never classifies a lack of strong fit as no compatible pipe",()=>{
    const a=analyze();
    expect(find(a,"b1").status).toBe("Covered");
    expect(a.decisions.filter(d=>d.category==="Coverage gap").map(d=>d.finding)).not.toContain("Blend b1");
    expect(STRATEGY_THRESHOLDS.compatible).toBeLessThan(STRATEGY_THRESHOLDS.strong);
  });
  it("accepts an explicit flake dedication but not exact blend name as whole-category dedication",()=>{
    const dedicated=analyze({...data,pipes:[rawPipe("p1",["Flake specialist"]),rawPipe("p2")]});
    expect(dedicated.pipe.lanes.find(l=>l.category==="Flake family")).toMatchObject({status:"Documented coverage",designated:1});
    const exact=analyze({...data,pipes:[rawPipe("p1",["Blend b1"]),rawPipe("p2")]});
    expect(exact.pipe.lanes.find(l=>l.category==="Flake family")).toMatchObject({status:"Specialization gap"});
  });
  it("reports a designation mismatch separately",()=>{
    const a=analyze({...data,pipes:[rawPipe("p1",["Flake"]),rawPipe("p2")]},{pairingChart:[
      matrixRow("p1",{b1:[4,.9],b2:[4,.9],b3:[4,.9],b4:[4,.9]}),matrixRow("p2",{b1:[7,.9],b2:[7,.9],b3:[4,.9],b4:[3,.9]})]});
    expect(a.pipe.lanes.find(l=>l.category==="Flake family")).toMatchObject({status:"Designation mismatch",covered:2,designated:1,designatedCoverage:0});
  });
  it("does not establish gaps with missing pair results, excluded pipes, or provisional data",()=>{
    expect(find(analyze(data,{pairingChart:[matrix.pairingChart[0]]}),"b3").status).toBe("Uncertain");
    expect(find(analyze({...data,pipes:[rawPipe("p1"),rawPipe("p2",[],{ai_excluded:true})]}),"b3").status).toBe("Uncertain");
    const partial=buildCollectionStrategy(context(),{complete:false});
    expect(find(partial,"b3").status).toBe("Uncertain");
    expect(partial.pipe.lanes.find(l=>l.category==="Flake family").status).toBe("Provisional coverage");
  });
  it("excludes retired, sold, zero-stock and AI-excluded records from the matrix",()=>{
    const a=analyze({...data,pipes:[...data.pipes,rawPipe("old",[],{lifecycle_status:"sold"})],blends:[...data.blends,rawBlend("zero",{bulk_total_quantity_oz:0}),rawBlend("excluded",{ai_excluded:true}),rawBlend("retired",{retired:true})]});
    expect(a.pipe.pipes.map(p=>p.id)).toEqual(["p1","p2"]);
    expect(a.pipe.coverage.map(b=>b.id)).toEqual(["b1","b2","b3","b4"]);
  });
  it("classifies no owned active pipes as a scoped gap, but not a failed load",()=>{
    const a=analyze({pipes:[],blends:[rawBlend("b1")]},{pairingChart:[]});
    expect(find(a,"b1").status).toBe("Coverage gap");
    expect(buildCollectionStrategy(context({pipes:[],blends:[rawBlend("b1")]},{pairingChart:[]}),{complete:false}).pipe.coverage[0].status).toBe("Uncertain");
  });
  it("requires measured geometry and actual compatible overlap before suggesting pipe redundancy",()=>{
    expect(analyze().overlaps).toHaveLength(1);
    expect(analyze().overlaps[0].evidence).toContain("2/2 compatible blend overlap");
    expect(analyze({...data,pipes:[rawPipe("p1"),rawPipe("p2",[],{bowl_depth_mm:null})]}).overlaps).toHaveLength(0);
    expect(analyze({...data,pipes:[rawPipe("p1"),rawPipe("p2",[],{bowl_diameter_mm:25})]}).overlaps).toHaveLength(0);
  });
  it("uses known-record denominators and dedupes historical sessions within each module",()=>{
    const a=analyze({...data,pipes:[rawPipe("p1"),rawPipe("p2"),rawPipe("p3",[],{maker:""}),rawPipe("p4"),rawPipe("p5")],smokingLogs:[{id:"log1",pipe_id:"p1",blend_id:"b1",date:"2026-03-01"},{id:"log1",pipe_id:"p1",blend_id:"b1",date:"2026-03-01"}]});
    const maker=a.diversity.find(r=>r.module==="Pipes"&&r.dimension==="Maker");
    expect(maker).toMatchObject({recorded:"4/5",topShare:100,missing:1});
    expect(a.preferences.find(r=>r.module==="Pipes")).toMatchObject({linked:"1/5",sessions:1});
    expect(a.preferences.find(r=>r.module==="Tobacco").sessions).toBe(1);
  });
  it("does not claim profile overlap from unknown metadata",()=>{
    const whiskey={distillery:"Maker",type:"Single Malt",region:"Highland",age:12,abv:46,bottle_count:1};
    const a=analyze({bottles:[{...whiskey,id:"w1",name:"One"},{...whiskey,id:"w2",name:"Two"},{...whiskey,id:"w3",name:"Unknown proof",abv:null}]});
    expect(a.overlaps).toHaveLength(1);
    expect(a.overlaps[0].records).toBe("One / Two");
    expect(a.overlaps[0].evidence).toContain("not duplicate identity");
  });
  it("includes the decision register and method in real report outputs and exports",()=>{
    const result=runReport("strategy",context());
    expect(result.empty).toBeFalsy();
    expect(result.tables.map(t=>t.id)).toContain("strategy-decisions");
    expect(buildReportCsv(result)).toContain("Prioritized decision register");
    expect(createReportPdf(result).getNumberOfPages()).toBeGreaterThan(1);
    expect(result.disclosures.join(" ")).toContain("Compatibility is a model estimate");
    const spec=runReport("specialization",context());
    expect(spec.tables.some(t=>t.id==="strategy-gap-types")).toBe(true);
    expect(spec.insights.find(i=>i.title==="Functional coverage vs specialization")?.text).toBe(result.insights[0].text);
  });
  it("makes cross-module coverage explicitly not evaluated in single-module reports",()=>{
    const result=runReport("strategy",buildReportContext({data:{...data,wines:[{id:"wine",name:"Wine",style:"red",quantity:2}]},filters:{...DEFAULT_FILTERS,modules:{pipe:false,whiskey:false,cigar:false,wine:true}}}));
    expect(result.kpis.find(k=>k.label==="Modeled coverage gaps").value).toBe("Not evaluated");
    expect(result.tables.find(t=>t.id==="strategy-diversity").rows.every(r=>r.module==="Wines")).toBe(true);
  });
  it("routes decision questions without intercepting a record change",()=>{
    expect(detectReportRequest("What is the biggest gap in my collection?")?.reportId).toBe("strategy");
    expect(detectReportRequest("Show me my pipe specialization gaps")?.route).toContain("module=pipekeeper");
    expect(detectReportRequest("Change the specialization of my pipe")).toBeNull();
    expect(detectReportingRequest("show me my coverage gaps")?.reportId).toBe("strategy");
    const preview=buildConversationalReport(data,detectReportRequest("Show me my pipe coverage gaps"));
    expect(preview).toContain("Provisional");
    const result=runReport("strategy",context());
    expect(explainReport({result,question:"coverage gap"}).answer).toContain("modeled compatible pipe");
  });
  it("requests full authenticated and enabled data only; propagates fetch failure",async()=>{
    const filter=vi.fn().mockResolvedValue([{id:"wine"}]);
    const entities={Wine:{filter},WineTasting:{filter},Pipe:{filter:vi.fn()}};
    const result=await loadStrategyRecords(entities,{email:"owner@example.test"},{pipekeeper:false,winekeeper:true},"winekeeper");
    expect(result.wines).toHaveLength(1);
    expect(filter).toHaveBeenCalledWith({created_by:"owner@example.test"}, "-updated_date",5000,0);
    expect(entities.Pipe.filter).not.toHaveBeenCalled();
    filter.mockRejectedValue(new Error("load failed"));
    await expect(loadStrategyRecords(entities,{email:"owner@example.test"},{winekeeper:true})).rejects.toThrow("load failed");
  });
});

describe("shared strategy-informed designation evidence",()=>{
  const rows=r=>r.tables.find(t=>t.id==="strategy-role-review")?.rows||[];
  const fixture={pipes:[rawPipe("p1",["Virginia"]),rawPipe("p2",["Virginia"]),rawPipe("private",[],{scope:"collector_only"})],blends:[rawBlend("b1",{cut:"Flake"}),rawBlend("b2",{cut:"Broken Flake"}),rawBlend("b3",{blend_type:"English",cut:"Ribbon"})]};
  it("uses the same category review across all three reports and keeps annotations independent of scores",()=>{
    const before=JSON.stringify(fixture);
    const ctx=buildReportContext({data:fixture,userProfile:{specialization_goal:"coverage"}});
    const strategy=runReport("strategy",ctx), balance=runReport("blend-coverage",ctx), spec=runReport("specialization",ctx);
    expect(rows(strategy).length).toBeGreaterThan(0);
    expect(rows(balance)).toEqual(rows(strategy));
    expect(rows(spec)).toEqual(rows(strategy));
    expect(rows(balance).find(r=>r.name==="Cut: Flake family")).toMatchObject({status:"Specialization gap",goal:"Most Blend Coverage",coverage:"2/2",gain:2});
    expect(rows(balance).find(r=>r.name==="Cut: Flake family").review).toContain("No score change modeled");
    expect(rows(balance).every(r=>r.candidateId!=="private")).toBe(true);
    expect(JSON.stringify(fixture)).toBe(before);
  });
  it("does not offer category alternatives for a truncated matrix or a contradictory chamber record",()=>{
    const ctx=buildReportContext({data:fixture,pairing:{pairingChart:[matrixRow("p1",{b1:[9,.9],b2:[9,.9],b3:[9,.9]})]}});
    expect(strategyDesignationReview(buildCollectionStrategy(ctx).pipe)).toEqual([]);
    expect(rows(analyzeBlendCoverage(ctx))).toEqual([]);
    const conflict={...fixture,pipes:[rawPipe("p1",["Virginia"],{bowl_width_mm:17}),rawPipe("p2",["Virginia"])]};
    const r=runReport("strategy",buildReportContext({data:conflict}));
    expect(rows(r).length).toBeGreaterThan(0);
    expect(rows(r).every(x=>x.candidateId!=="p1")).toBe(true);
  });
});

it('uses canonical family for analytical lanes even when recorded secondary family disagrees',()=>{
 const d={pipes:[rawPipe('p1',['English'])],blends:[rawBlend('b1',{blend_type:'English',blend_family:'Virginia',is_aromatic:true})]};
 const a=analyze(d,{pairingChart:[matrixRow('p1',{b1:[8,.9]})]});
 expect(a.pipe.lanes.filter(l=>l.dimension==='Family').map(l=>l.key)).toEqual(['english balkan']);
 expect(a.pipe.lanes.find(l=>l.dimension==='Family').designatedCoverage).toBe(1);
});
