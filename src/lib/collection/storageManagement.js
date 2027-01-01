import {requireOwnedStorageRecord,isOwnedStorageRecord} from './storageScope.js';
const entities={pipes:'Pipe',whiskey:'Bottle',wine:'Wine',tobacco:'TobaccoBlend'};
async function assertAccount(api,user){
  const current=await api.auth.me();
  if(!user?.id||!user.email||current?.id!==user.id||current.email!==user.email)throw Error('Account changed');
}
export function storageLocationDraft(module,name,capacity){
  if(!Object.hasOwn(entities,module))throw Error('Unsupported storage module');
  const title=typeof name==='string'?name.trim():'';
  if(!title||title.length>120)throw Error('Invalid location name');
  const raw=String(capacity??'').trim();
  if(raw&&!/^\d+$/.test(raw))throw Error('Invalid capacity');
  const n=raw?Number(raw):null;
  if(n!==null&&(!Number.isSafeInteger(n)||n<1))throw Error('Invalid capacity');
  return {name:title,module,location_type:'other',...(n===null?{}:{capacity_count:n})};
}
export async function createOwnedLocation(api,user,module,name,capacity){
  const draft=storageLocationDraft(module,name,capacity);
  await assertAccount(api,user);
  const saved=await api.entities.StorageLocation.create({...draft,created_by:user.email});
  await assertAccount(api,user);
  if(!isOwnedStorageRecord(saved,user,'email')||saved.module!==module||saved.name!==draft.name)throw Error('Location save could not be verified');
  return saved;
}
export async function assignOwnedLocation(api,user,module,recordId,locationId,expectedRevision){
  if(!Object.hasOwn(entities,module))throw Error('Unsupported storage module');
  await assertAccount(api,user);
  const entity=api.entities[entities[module]];
  const row=await requireOwnedStorageRecord(entity,user,recordId);
  if(!expectedRevision||row.updated_date!==expectedRevision||row.is_archived||(row.lifecycle_status&&row.lifecycle_status!=='active'))throw Error('Record changed');
  if(locationId){
    const location=await requireOwnedStorageRecord(api.entities.StorageLocation,user,locationId,'email');
    if(![module,'shared'].includes(location.module))throw Error('Wrong storage module');
  }
  await assertAccount(api,user);
  const owner=row.created_by_id?{created_by_id:row.created_by_id}:{created_by:row.created_by,created_by_id:{$in:[null,'']}};
  const result=await entity.updateMany({id:recordId,updated_date:expectedRevision,...owner},{$set:{storage_location_id:locationId||null}});
  if(result?.success!==true||result.updated!==1||result.has_more)throw Error('Assignment could not be verified');
  await assertAccount(api,user);
  const saved=await requireOwnedStorageRecord(entity,user,recordId);
  if((saved.storage_location_id||null)!==(locationId||null))throw Error('Assignment could not be verified');
  return saved;
}

export async function editOwnedLocation(api,user,module,id,name,capacity,revision){
  const draft=storageLocationDraft(module,name,capacity);
  await assertAccount(api,user);
  const entity=api.entities.StorageLocation;
  const row=await requireOwnedStorageRecord(entity,user,id,'email');
  // Shared locations affect other modules; edit only module-specific locations here.
  if(row.module!==module||!revision||row.updated_date!==revision)throw Error('Location changed or is shared');
  const patch={name:draft.name,capacity_count:draft.capacity_count??null};
  await assertAccount(api,user);
  const result=await entity.updateMany({id,created_by:row.created_by,module,updated_date:revision},{$set:patch});
  if(result?.success!==true||result.updated!==1||result.has_more)throw Error('Location save could not be verified');
  await assertAccount(api,user);
  const saved=await requireOwnedStorageRecord(entity,user,id,'email');
  if(saved.name!==patch.name||(saved.capacity_count??null)!==patch.capacity_count)throw Error('Location save could not be verified');
  return saved;
}
