// Pure admission policy. No network, credentials, or private inventory.
export function planCatalogRefresh(sources,{now=Date.now(),maxSources=10}={}){
 if(!Number.isFinite(now)||!Number.isInteger(maxSources)||maxSources<1||maxSources>100)throw Error('Invalid refresh budget');
 const eligible=[],blocked=[];
 for(const source of sources||[]){
  let reason;
  if(!source?.id||source.permission!=='approved'||source.refreshEnabled!==true)reason='permission';
  else if(!source.adapterVerified||!source.rollbackVerified)reason='readiness';
  else if(!Number.isInteger(source.maxRecords)||source.maxRecords<1||source.maxRecords>10000)reason='budget';
  else if(Number.isFinite(source.nextAttemptAt)&&source.nextAttemptAt>now)reason='notDue';
  if(reason)blocked.push({id:source?.id,reason});else eligible.push(source);
 }
 eligible.sort((a,b)=>(a.lastSuccessAt||0)-(b.lastSuccessAt||0)||a.id.localeCompare(b.id));
 return {jobs:eligible.slice(0,maxSources).map(s=>({id:s.id,cursor:s.cursor??null,maxRecords:s.maxRecords})),blocked:[...blocked,...eligible.slice(maxSources).map(s=>({id:s.id,reason:'runBudget'}))]};
}
