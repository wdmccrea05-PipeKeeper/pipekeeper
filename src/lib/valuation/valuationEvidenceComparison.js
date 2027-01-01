// Compare like-for-like recorded evidence, never acquisition cost versus appraisal,
// never different currencies or distinct physical records.
export function compareValuationEvidence(entries){
 const groups=new Map();
 for(const e of entries||[]){
  if(!e.recordId||!e.recordEntity||!e.kind||!e.currency||!Number.isFinite(e.amount)||e.amount<0||!e.valuationDate||!Number.isFinite(Date.parse(e.valuationDate)))continue;
  if(!['appraisal','user_estimate','replacement_value','reference_valuation'].includes(e.kind))continue;
  const key=JSON.stringify([e.recordEntity,e.recordId,e.kind,e.currency,e.sourceType||'unknown',e.methodology||'unknown']);
  if(!groups.has(key))groups.set(key,[]);groups.get(key).push(e);
 }
 const result=new Map();
 for(const rows of groups.values()){
  rows.sort((a,b)=>Date.parse(a.valuationDate)-Date.parse(b.valuationDate));
  for(let i=1;i<rows.length;i++){
   const current=rows[i],previous=rows[i-1];
   if(Date.parse(current.valuationDate)<=Date.parse(previous.valuationDate))continue;
   const difference=current.amount-previous.amount;
   result.set(current.id,{difference,percent:previous.amount>0?difference/previous.amount*100:null,previousDate:previous.valuationDate,currency:current.currency});
  }
 }
 return result;
}
