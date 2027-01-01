import {it,expect} from 'vitest';
import {planCatalogRefresh} from './catalogRefreshPolicy';
const source={id:'a',permission:'approved',refreshEnabled:true,adapterVerified:true,rollbackVerified:true,maxRecords:100};
it('fails closed for permission pending, unverified adapters and disabled sources',()=>{
 const result=planCatalogRefresh([{...source,permission:'pending'},{...source,id:'b',adapterVerified:false},{...source,id:'c',refreshEnabled:false}]);
 expect(result.jobs).toEqual([]);expect(result.blocked.map(x=>x.reason)).toEqual(['permission','readiness','permission']);
});
it('prioritizes oldest successful refresh within bounded source and record budgets',()=>{
 const result=planCatalogRefresh([{...source,lastSuccessAt:20},{...source,id:'b',lastSuccessAt:10,cursor:'next'},{...source,id:'c',maxRecords:10001}],{now:100,maxSources:1});
 expect(result.jobs).toEqual([{id:'b',cursor:'next',maxRecords:100}]);expect(result.blocked.map(x=>x.reason)).toEqual(['budget','runBudget']);
});

it('fails closed for duplicate IDs, malformed readiness flags, invalid cursors and schedules',()=>{
 const result=planCatalogRefresh([{...source},{...source},{...source,id:'b',adapterVerified:'false'},{...source,id:'c',cursor:{}},{...source,id:'d',nextAttemptAt:'tomorrow'},{...source,id:17}]);
 expect(result.jobs).toEqual([]);
 expect(result.blocked.map(x=>x.reason)).toEqual(['duplicate','duplicate','readiness','cursor','schedule','permission']);
});
