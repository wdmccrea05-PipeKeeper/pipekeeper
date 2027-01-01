import {planCatalogRefresh} from './catalogRefreshPolicy';
// Adapter must stage candidates, never publish them. Cursor advancement is
// delegated to an atomic staging/checkpoint transaction.
export async function runCatalogRefresh(sources,{adapters,store,now=Date.now(),maxSources=10}){
 const plan=planCatalogRefresh(sources,{now,maxSources});
 const outcomes=[];
 for(const job of plan.jobs){
  try{
   const adapter=Object.hasOwn(adapters,job.id)?adapters[job.id]:null;
   if(typeof adapter!=='function')throw Error('Adapter unavailable');
   const batch=await adapter({cursor:job.cursor,limit:job.maxRecords});
   if(!Array.isArray(batch?.records)||batch.records.length>job.maxRecords||typeof batch.nextCursor!=='string'||!batch.nextCursor||batch.nextCursor.length>2048||((batch.records.length||batch.moreAvailable===true)&&batch.nextCursor===job.cursor)||(batch.moreAvailable!=null&&typeof batch.moreAvailable!=='boolean'))throw Error('Invalid batch');
   const ids=new Set();
   for(const row of batch.records){
    if(!row||typeof row.sourceId!=='string'||!row.sourceId||ids.has(row.sourceId)||row.sourceId.length>256)throw Error('Invalid source identity');
    ids.add(row.sourceId);
   }
   const saved=await store.stageAndCheckpoint({sourceId:job.id,expectedCursor:job.cursor,nextCursor:batch.nextCursor,records:batch.records,reviewRequired:true,...(batch.moreAvailable!=null?{moreAvailable:batch.moreAvailable}:{})});
   if(saved?.committed!==true||saved.cursor!==batch.nextCursor||saved.count!==batch.records.length)throw Error('Checkpoint not verified');
   outcomes.push({id:job.id,status:'staged',count:saved.count});
  }catch{outcomes.push({id:job.id,status:'failed'});}
 }
 return {outcomes,blocked:plan.blocked};
}
