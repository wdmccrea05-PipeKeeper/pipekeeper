import {it,expect,vi} from 'vitest';
import {reconcileRecordedCatalogAudits} from './catalogAuditReconcile';
it('never creates an audit event when evidence is missing or ambiguous',async()=>{
 const user={id:'u',email:'u@example.com'};
 const intent={id:'i',owner_id:'u',created_by:user.email,status:'verified',record_kind:'pipe',record_id:'p'};
 const create=vi.fn(),updateMany=vi.fn();
 const api={auth:{me:async()=>user},entities:{CatalogAuditIntent:{filter:async(q,s,l,skip)=>skip?[]:[intent],updateMany},CollectionActivity:{filter:async()=>[],create}}};
 expect(await reconcileRecordedCatalogAudits(api,user)).toEqual({recorded:0,missing:1,conflict:0,failed:0});
 expect(create).not.toHaveBeenCalled();expect(updateMany).not.toHaveBeenCalled();
});
