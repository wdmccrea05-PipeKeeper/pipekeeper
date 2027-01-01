import {it,expect,vi} from 'vitest';
import {prepareCatalogAudit,advanceCatalogAudit} from './catalogAuditIntent';
const user={id:'u',email:'u@example.com'};
function fixture(){let row;const entity={create:vi.fn(async d=>(row={...d,id:'i',created_by:user.email,updated_date:'r'})),filter:vi.fn(async(q,s,l,skip)=>skip?[]:[row]),updateMany:vi.fn(async(q,p)=>{Object.assign(row,p.$set);return {success:true,updated:1,has_more:false};})};return {entity,api:{auth:{me:async()=>user},entities:{CatalogAuditIntent:entity}}};}
it('persists prepared evidence and only advances verified revisions',async()=>{
 const {api,entity}=fixture();const row=await prepareCatalogAudit(api,user,{kind:'pipe',recordId:'p',revision:'1',changes:[{field:'shape',before:'A',after:'B'}],reference:{id:'ref'}});
 expect(row.status).toBe('prepared');
 await expect(advanceCatalogAudit(api,user,row.id,'prepared','verified')).rejects.toThrow();
 await advanceCatalogAudit(api,user,row.id,'prepared','verified','2');
 expect(entity.updateMany.mock.calls[0][0].status).toBe('prepared');
 expect((await advanceCatalogAudit(api,user,row.id,'verified','recorded')).status).toBe('recorded');
});
it('rejects skipping verification',async()=>{const {api,entity}=fixture();await expect(advanceCatalogAudit(api,user,'i','prepared','recorded')).rejects.toThrow();expect(entity.updateMany).not.toHaveBeenCalled();});

it('requires platform creator and namespaced owner on every catalog audit operation',async()=>{
 const {default:raw}=await import('../../../base44/entities/CatalogAuditIntent.jsonc?raw');
 const {rls}=JSON.parse(raw);
 for(const op of ['read','create','update','delete']){
  expect(rls[op]).toEqual({$and:[
   {created_by_id:'{{user.id}}'},
   {created_by:'{{user.email}}'},
   {'data.owner_id':'{{user.id}}'},
  ]});
 }
});
