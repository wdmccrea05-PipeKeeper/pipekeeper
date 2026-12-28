import { fetchAllEntities } from "@/lib/base44/fetchAllEntities";

/** Curator's on-demand full-data path. Same sources and owner filter as Reporting Center. */
export async function loadStrategyRecords(entities, profile, enabled, module=null){
  if(!profile?.email)throw new Error("No authenticated collector");
  const specs={
    pipekeeper:[["pipes","Pipe","-updated_date"],["blends","TobaccoBlend","-updated_date"],["smokingLogs","SmokingLog","-date"]],
    whiskeykeeper:[["bottles","Bottle","-updated_date"],["tastingLogs","TastingLog","-tasting_date"]],
    cigarkeeper:[["cigars","Cigar","-updated_date"],["cigarSessions","CigarSession","-date"]],
    winekeeper:[["wines","Wine","-updated_date"],["wineTastings","WineTasting","-date"]]
  };
  const selected=Object.entries(specs).filter(([key])=>enabled?.[key]&&(!module||module===key)).flatMap(([,v])=>v);
  const rows=await Promise.all(selected.map(async ([key,entity,sort])=>[
    key,await fetchAllEntities(entities[entity],{created_by:profile.email},sort,5000,200,undefined,{strict:true})
  ]));
  return Object.fromEntries(rows);
}
