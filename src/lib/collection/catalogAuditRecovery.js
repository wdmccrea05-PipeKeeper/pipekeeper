// Recovery evidence is deliberately conservative: never reconstruct an audit
// event from current values alone or assume a failed response means no write.
export function classifyCatalogAuditRecovery(intent,record,events){
 if(!intent?.id||!intent.recordId||!intent.ownerId||!intent.patch||!Object.keys(intent.patch).length)return 'invalid';
 if(!record||record.id!==intent.recordId||record.created_by_id!==intent.ownerId)return 'unverified';
 if(!Array.isArray(events))return 'unverified';
 const matches=events.filter(e=>e.record_id===intent.recordId&&e.recovery_id===intent.id);
 if(matches.length===1)return 'alreadyRecorded';
 if(matches.length>1)return 'conflict';
 if(!intent.savedRevision||record.updated_date!==intent.savedRevision)return 'unverified';
 if(!Object.entries(intent.patch).every(([k,v])=>JSON.stringify(record[k])===JSON.stringify(v)))return 'unverified';
 return 'reviewRequired';
}
