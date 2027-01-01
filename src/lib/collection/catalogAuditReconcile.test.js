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
it('requires matching source and changed fields before marking an audit recorded',async()=>{
 const user={id:'u',email:'u@example.com'};
 const reference={referenceId:'ref',url:'https://example.com',verifiedAt:'2026-01-01'};
 let intent={id:'i',owner_id:'u',created_by:user.email,status:'verified',record_kind:'pipe',record_id:'p',updated_date:'r',evidence:JSON.stringify({changes:[{field:'maker',before:'A',after:'B'}],reference})};
 let event={id:'e',created_by_id:'u',recovery_id:'i',record_id:'p',record_entity:'Pipe',event_type:'updated',actor_email:user.email,changed_fields:['maker'],detail:JSON.stringify({...reference,referenceId:'wrong'})};
 const filter=rows=>async(q,s,l,skip)=>skip?[]:rows().filter(r=>Object.entries(q).every(([k,v])=>r[k]===v));
 const updateMany=vi.fn(async(q,ops)=>{intent={...intent,...ops.$set};return {success:true,updated:1,has_more:false};});
 const api={auth:{me:async()=>user},entities:{CatalogAuditIntent:{filter:filter(()=>[intent]),updateMany},CollectionActivity:{filter:filter(()=>[event])}}};
 expect((await reconcileRecordedCatalogAudits(api,user)).conflict).toBe(1);
 expect(updateMany).not.toHaveBeenCalled();
 event={...event,detail:JSON.stringify({...reference,changes:[{field:'maker',before:'A',after:'C'}]})};
 expect((await reconcileRecordedCatalogAudits(api,user)).conflict).toBe(1);
 expect(updateMany).not.toHaveBeenCalled();
 event={...event,detail:JSON.stringify({...reference,changes:[{field:'maker',before:'A',after:'B'}]})};
 expect((await reconcileRecordedCatalogAudits(api,user)).recorded).toBe(1);
 expect(intent.status).toBe('recorded');
});
