import {readOwnedStorageRecords} from './storageScope';
const allowed=['pipe','blend','cigar','bottle','wine'];
function scopeOf(kinds){if(!Array.isArray(kinds)||!kinds.length||kinds.some(k=>!allowed.includes(k)))throw Error('Invalid scope');return [...new Set(kinds)].sort().join(',');}
async function check(api,user){const me=await api.auth.me();if(!user?.id||!user.email||me?.id!==user.id||me?.email!==user.email)throw Error('Account changed');}
export function snapshotDraft(user,kinds,result){
 const scope=scopeOf(kinds);
 if(!user?.id||!Number.isFinite(result?.finishedAt)||result.finishedAt<=0||result.stats?.errors!==0||!Array.isArray(result.proposals))throw Error('Incomplete scan');
 const ids=[...new Set(result.proposals.filter(p=>p.rows?.length&&kinds.includes(p.kind)).map(p=>p.kind+':'+p.recordId))];
 if(ids.length>5000||ids.some(id=>! /^(pipe|blend|cigar|bottle|wine):[A-Za-z0-9_-]{1,128}$/.test(id)))throw Error('Invalid pending records');
 return {owner_id:user.id,scope,finished_at:result.finishedAt,record_ids:ids};
}
export async function persistCatalogSnapshot(api,user,kinds,result){
 const draft=snapshotDraft(user,kinds,result);await check(api,user);
 const saved=await api.entities.CatalogReviewSnapshot.create(draft);await check(api,user);
 if(!saved?.id||saved.owner_id!==user.id||saved.scope!==draft.scope||saved.finished_at!==draft.finished_at||JSON.stringify(saved.record_ids)!==JSON.stringify(draft.record_ids))throw Error('Snapshot not verified');
 return saved;
}
export async function loadCatalogSnapshot(api,user,kinds){
 const scope=scopeOf(kinds);await check(api,user);
 const rows=await readOwnedStorageRecords(api.entities.CatalogReviewSnapshot,user,{ownerMode:'email',where:{owner_id:user.id,scope}});await check(api,user);
 return rows.filter(r=>Number.isFinite(r.finished_at)&&r.finished_at>0&&r.finished_at<=Date.now()&&Array.isArray(r.record_ids)&&r.record_ids.length<=5000&&new Set(r.record_ids).size===r.record_ids.length&&r.record_ids.every(id=>typeof id==='string'&&/^(pipe|blend|cigar|bottle|wine):[A-Za-z0-9_-]{1,128}$/.test(id)&&kinds.includes(id.split(':')[0]))).sort((a,b)=>b.finished_at-a.finished_at)[0]||null;
}
