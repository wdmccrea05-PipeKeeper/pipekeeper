import {readOwnedStorageRecords} from './storageScope';
import {advanceCatalogAudit} from './catalogAuditIntent';
const entities={pipe:'Pipe',blend:'TobaccoBlend',cigar:'Cigar',bottle:'Bottle',wine:'Wine'};
export async function reconcileRecordedCatalogAudits(api,user){
 const check=async()=>{const me=await api.auth.me();if(!user?.id||!user.email||me?.id!==user.id||me?.email!==user.email)throw Error('Account changed');};
 await check();
 const intents=await readOwnedStorageRecords(api.entities.CatalogAuditIntent,user,{ownerMode:'email',where:{owner_id:user.id,status:'verified'}});
 const result={recorded:0,missing:0,conflict:0,failed:0};
 for(const intent of intents){
  await check();
  try{
   const kind=entities[intent.record_kind];if(!kind){result.failed++;continue;}
   const events=await readOwnedStorageRecords(api.entities.CollectionActivity,user,{ownerMode:'id',where:{recovery_id:intent.id,record_id:intent.record_id,record_entity:kind}});
   if(events.length!==1){result[events.length?'conflict':'missing']++;continue;}
   await advanceCatalogAudit(api,user,intent.id,'verified','recorded');result.recorded++;
  }catch{result.failed++;}
 }
 await check();return result;
}
