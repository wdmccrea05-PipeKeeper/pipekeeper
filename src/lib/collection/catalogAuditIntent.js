import {requireOwnedStorageRecord} from './storageScope';
async function check(api,user){const me=await api.auth.me();if(!user?.id||!user.email||me?.id!==user.id||me?.email!==user.email)throw Error('Account changed');}
export async function prepareCatalogAudit(api,user,{kind,recordId,revision,changes,reference}){
 if(!['pipe','blend','cigar','bottle','wine'].includes(kind)||!recordId||!revision||!Array.isArray(changes)||!changes.length)throw Error('Invalid audit evidence');
 const evidence=JSON.stringify({changes,reference});
 if(evidence.length>30000)throw Error('Audit evidence too large');
 await check(api,user);
 const entity=api.entities.CatalogAuditIntent;
 const draft={owner_id:user.id,record_kind:kind,record_id:recordId,before_revision:revision,evidence,status:'prepared'};
 const row=await entity.create(draft);
 await check(api,user);
 const saved=await requireOwnedStorageRecord(entity,user,row.id,'email');
 if(!Object.entries(draft).every(([k,v])=>saved[k]===v))throw Error('Audit intent not verified');
 return saved;
}
export async function advanceCatalogAudit(api,user,id,from,to,savedRevision){
 if(!((from==='prepared'&&['verified','uncertain'].includes(to))||(from==='verified'&&to==='recorded')))throw Error('Invalid audit transition');
 if(to==='verified'&&!savedRevision)throw Error('Missing verified revision');
 await check(api,user);
 const entity=api.entities.CatalogAuditIntent;
 const row=await requireOwnedStorageRecord(entity,user,id,'email');
 if(row.owner_id!==user.id||row.status!==from||!row.updated_date)throw Error('Audit intent changed');
 const patch={status:to,...(to==='verified'?{saved_revision:savedRevision}:{})};
 const result=await entity.updateMany({id,owner_id:user.id,created_by:user.email,status:from,updated_date:row.updated_date},{$set:patch});
 if(result?.success!==true||result.updated!==1||result.has_more)throw Error('Audit transition not verified');
 await check(api,user);
 const saved=await requireOwnedStorageRecord(entity,user,id,'email');
 if(saved.owner_id!==user.id||!Object.entries(patch).every(([k,v])=>saved[k]===v))throw Error('Audit transition not verified');
 return saved;
}
