import {it,expect,vi} from 'vitest';
import {runCatalogRefresh} from './catalogRefreshRunner';
const source={id:'a',permission:'approved',refreshEnabled:true,adapterVerified:true,rollbackVerified:true,maxRecords:2,cursor:'old'};
it('stages bounded changes with a conditional checkpoint, never publishes',async()=>{
 const adapter=vi.fn(async()=>({records:[{sourceId:'p'}],nextCursor:'new'}));
 const stageAndCheckpoint=vi.fn(async()=>({committed:true,cursor:'new',count:1}));
 const result=await runCatalogRefresh([source],{adapters:{a:adapter},store:{stageAndCheckpoint}});
 expect(result.outcomes).toEqual([{id:'a',status:'staged',count:1}]);
 expect(stageAndCheckpoint).toHaveBeenCalledWith({sourceId:'a',expectedCursor:'old',nextCursor:'new',records:[{sourceId:'p'}],reviewRequired:true});
});
it('blocks unapproved sources and rejects duplicate identities before staging',async()=>{
 const adapter=vi.fn(async()=>({records:[{sourceId:'p'},{sourceId:'p'}],nextCursor:'new'}));
 const stageAndCheckpoint=vi.fn();
 const result=await runCatalogRefresh([source,{...source,id:'b',permission:'pending'}],{adapters:{a:adapter,b:adapter},store:{stageAndCheckpoint}});
 expect(adapter).toHaveBeenCalledTimes(1);expect(stageAndCheckpoint).not.toHaveBeenCalled();expect(result.outcomes[0].status).toBe('failed');
});

it('refuses nonempty batches that do not advance their checkpoint',async()=>{
 const adapter=vi.fn(async()=>({records:[{sourceId:'p'}],nextCursor:'old'}));
 const stageAndCheckpoint=vi.fn();
 const result=await runCatalogRefresh([source],{adapters:{a:adapter},store:{stageAndCheckpoint}});
 expect(result.outcomes).toEqual([{id:'a',status:'failed'}]);
 expect(stageAndCheckpoint).not.toHaveBeenCalled();
});
