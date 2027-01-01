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
   const kind=Object.hasOwn(entities,intent.record_kind)?entities[intent.record_kind]:null;if(!kind){result.failed++;continue;}
   const events=await readOwnedStorageRecords(api.entities.CollectionActivity,user,{ownerMode:'id',where:{recovery_id:intent.id,record_id:intent.record_id,record_entity:kind}});
   if(events.length!==1){result[events.length?'conflict':'missing']++;continue;}
   const event=events[0];
   let evidence,detail;
   try{evidence=JSON.parse(intent.evidence);detail=JSON.parse(event.detail);}catch{result.conflict++;continue;}
   const expected=evidence?.changes;
   if(event.event_type!=='updated'||event.actor_email!==user.email||!Array.isArray(expected)||!expected.length||!Array.isArray(event.changed_fields)||event.changed_fields.length!==expected.length||!expected.every(c=>event.changed_fields.includes(c.field))||detail?.referenceId!==evidence.reference?.referenceId||detail?.url!==evidence.reference?.url||detail?.verifiedAt!==evidence.reference?.verifiedAt){result.conflict++;continue;}
   await advanceCatalogAudit(api,user,intent.id,'verified','recorded');result.recorded++;
  }catch{result.failed++;}
 }
 await check();return result;
}
