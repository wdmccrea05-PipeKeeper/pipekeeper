// Pure admission policy. No network, credentials, or private inventory.
export function planCatalogRefresh(sources,{now=Date.now(),maxSources=10}={}){
 if(!Number.isFinite(now)||!Number.isInteger(maxSources)||maxSources<1||maxSources>100)throw Error('Invalid refresh budget');
 if(!Array.isArray(sources))throw Error('Invalid sources');
 const validId=id=>typeof id==='string'&&id.length>0&&id.length<=128&&/^[A-Za-z0-9_-]+$/.test(id);
 const counts=new Map();
 for(const source of sources)if(validId(source?.id))counts.set(source.id,(counts.get(source.id)||0)+1);
 const eligible=[],blocked=[];
 for(const source of sources){
  let reason;
  if(!validId(source?.id)||source.permission!=='approved'||source.refreshEnabled!==true)reason='permission';
  else if(counts.get(source.id)!==1)reason='duplicate';
  else if(source.adapterVerified!==true||source.rollbackVerified!==true)reason='readiness';
  else if(!Number.isInteger(source.maxRecords)||source.maxRecords<1||source.maxRecords>10000)reason='budget';
  else if(source.cursor!=null&&(typeof source.cursor!=='string'||!source.cursor||source.cursor.length>2048))reason='cursor';
  else if(['nextAttemptAt','lastSuccessAt'].some(key=>source[key]!=null&&(!Number.isFinite(source[key])||source[key]<0)))reason='schedule';
  else if(Number.isFinite(source.nextAttemptAt)&&source.nextAttemptAt>now)reason='notDue';
  if(reason)blocked.push({id:validId(source?.id)?source.id:null,reason});else eligible.push(source);
 }
 eligible.sort((a,b)=>(a.lastSuccessAt||0)-(b.lastSuccessAt||0)||a.id.localeCompare(b.id));
 return {jobs:eligible.slice(0,maxSources).map(s=>({id:s.id,cursor:s.cursor??null,maxRecords:s.maxRecords})),blocked:[...blocked,...eligible.slice(maxSources).map(s=>({id:s.id,reason:'runBudget'}))]};
}
