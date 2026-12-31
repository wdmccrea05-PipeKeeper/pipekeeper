/** Historical journal documentation. No timing, amount, rating or frequency is
 * a compatibility weight or a target. Unlinked records are not inferred. */
export function uniqueJournalRecords(records=[]){
  const seen=new Set();
  return records.filter(record=>{
    if(!record||typeof record!=='object')return false;
    if(!record.id)return true; // two legacy same-day entries may be distinct
    if(seen.has(record.id))return false;
    seen.add(record.id);return true;
  });
}
const note=value=>typeof value==='string'?value.trim().replace(/[\r\n|]+/g,' ').slice(0,500):'';
const validNumber=(value,min,max)=>value!=null&&String(value).trim()!==''&&typeof value!=='boolean'&&Number.isFinite(Number(value))&&Number(value)>=min&&Number(value)<=max;
const dateOf=r=>{const d=Date.parse(r.date||r.created_date||'');return Number.isFinite(d)?d:null;};
const newest=(records,key)=>[...records].filter(r=>note(r[key])).sort((a,b)=>(dateOf(b)??-Infinity)-(dateOf(a)??-Infinity))[0];
const median=values=>{const sorted=[...values].sort((a,b)=>a-b),n=sorted.length,i=Math.floor(n/2);return n===0?null:n%2?sorted[i]:(sorted[i-1]+sorted[i])/2;};
export function summarizeJournalEvidence(records=[]){
  const rows=uniqueJournalRecords(records);
  const duration=rows.filter(r=>validNumber(r.duration_minutes,0,1440)).map(r=>Number(r.duration_minutes));
  const condition=rows.filter(r=>note(r.condition_observation)),residual=rows.filter(r=>note(r.residual_aroma_observation));
  const latest=(key)=>{const r=newest(rows,key);return r?{text:note(r[key]),date:dateOf(r)==null?null:new Date(dateOf(r)).toISOString().slice(0,10)}:null;};
  return {logs:rows.length,durationCount:duration.length,medianDuration:median(duration),ratingCount:rows.filter(r=>validNumber(r.session_rating,1,5)&&Number.isInteger(Number(r.session_rating))).length,quantityCount:rows.filter(r=>validNumber(r.recorded_quantity_grams,0,1000)).length,conditionCount:condition.length,residualCount:residual.length,latestCondition:latest('condition_observation'),latestResidual:latest('residual_aroma_observation')};
}
/** A parent association is not evidence about each interchangeable bowl.
 * Preserve unknown and stale variant identifiers instead of attributing to a named bowl. */
export function pipeJournalGroups(pipe,records=[]){
  if(!pipe?.id)return [];
  const bowls=Array.isArray(pipe.interchangeable_bowls)?pipe.interchangeable_bowls:[];
  const names=new Map(bowls.map((b,i)=>[String(b.bowl_variant_id||'bowl_'+i),b.name||b.bowl_name||'Bowl '+(i+1)]));
  const groups=new Map();
  for(const r of uniqueJournalRecords(records).filter(r=>r.pipe_id===pipe.id)){
    const id=r.bowl_variant_id&&r.bowl_variant_id!=='__none__'?String(r.bowl_variant_id):null;
    const k=id??'';
    if(!groups.has(k))groups.set(k,[]);
    groups.get(k).push(r);
  }
  return [...groups].map(([id,logs])=>({variantId:id||null,scope:id?(names.get(id)||'Unverified historical bowl ID: '+id):bowls.length?'Bowl unspecified — parent record only':'Pipe record',verifiedBowl:!!id&&names.has(id),...summarizeJournalEvidence(logs)}));
}
export function journalEvidenceSentence(summary,{includeNotes=false}={}){
  if(!summary?.logs)return 'No linked journal entries are available; prior condition is unknown.';
  const s=summary;
  const details=[s.durationCount+' with recorded elapsed time',s.ratingCount+' with a recorded rating',s.quantityCount+' with a recorded quantity',s.conditionCount+' with a condition observation',s.residualCount+' with a residual-aroma observation'];
  const lines=[s.logs+' linked journal '+(s.logs===1?'entry':'entries')+': '+details.join(', ')+'.'];
  if(includeNotes)for(const [label,value] of [['Condition',s.latestCondition],['Residual aroma',s.latestResidual]])if(value)lines.push(label+' — most recent recorded note'+(value.date?' ('+value.date+')':' (date unavailable)')+': “'+value.text+'”.');
  if(s.conditionCount||s.residualCount)lines.push('Review the recorded observations; they are not a verified finding or a prediction.');
  return lines.join(' ');
}
