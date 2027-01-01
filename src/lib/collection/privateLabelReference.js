import {requireOwnedStorageRecord,readOwnedStorageRecords} from './storageScope.js';
const routes=Object.freeze({pipe:['Pipe','PipeDetail'],cigar:['Cigar','CigarDetail'],bottle:['Bottle','BottleDetail'],wine:['Wine','WineDetail'],blend:['TobaccoBlend','TobaccoDetail']});
const validToken=token=>typeof token==='string'&&/^[a-f0-9]{48}$/.test(token);
const validId=id=>typeof id==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(id);
export function encodePrivateLabel(token){
 if(!validToken(token))throw Error('Invalid label reference');
 return 'ck:v2:'+token;
}
export function parsePrivateLabel(value){
 if(typeof value!=='string'||!/^ck:v2:[a-f0-9]{48}$/.test(value))return null;
 return {token:value.slice(6)};
}
async function checkAccount(api,user){
 const current=await api.auth.me();
 if(!user?.id||!user.email||current?.id!==user.id||current?.email!==user.email)throw Error('Label unavailable');
}
async function findLabel(api,user,token){
 const rows=await readOwnedStorageRecords(api.entities.PrivateLabel,user,{ownerMode:'email',where:{token,owner_id:user.id}});
 if(rows.length!==1||rows[0].is_active!==true)throw Error('Label unavailable');
 return rows[0];
}
export async function createPrivateLabel(api,user,kind,id){
 if(!Object.hasOwn(routes,kind)||!validId(id))throw Error('Invalid record');
 await checkAccount(api,user);
 await requireOwnedStorageRecord(api.entities[routes[kind][0]],user,id);
 await checkAccount(api,user);
 const token=Array.from(globalThis.crypto.getRandomValues(new Uint8Array(24)),n=>n.toString(16).padStart(2,'0')).join('');
 await api.entities.PrivateLabel.create({token,record_kind:kind,record_id:id,owner_id:user.id,created_by:user.email,is_active:true});
 await checkAccount(api,user);
 const saved=await findLabel(api,user,token);
 if(saved.record_kind!==kind||saved.record_id!==id)throw Error('Label unavailable');
 return encodePrivateLabel(token);
}
export async function resolvePrivateLabel(api,user,value){
 const ref=parsePrivateLabel(value);
 if(!ref)throw Error('Label unavailable');
 try{
  await checkAccount(api,user);
  const row=await findLabel(api,user,ref.token);
  if(!Object.hasOwn(routes,row.record_kind)||!validId(row.record_id))throw Error('Label unavailable');
  const [entity,route]=routes[row.record_kind];
  await requireOwnedStorageRecord(api.entities[entity],user,row.record_id);
  const latest=await findLabel(api,user,ref.token);
  if(latest.id!==row.id||latest.record_id!==row.record_id||latest.record_kind!==row.record_kind)throw Error('Label unavailable');
  await checkAccount(api,user);
  return '/'+route+'?id='+encodeURIComponent(row.record_id);
 }catch{throw Error('Label unavailable');}
}
export async function revokePrivateLabel(api,user,value){
 const ref=parsePrivateLabel(value);
 if(!ref)throw Error('Label unavailable');
 await checkAccount(api,user);
 const row=await findLabel(api,user,ref.token);
 await checkAccount(api,user);
 const result=await api.entities.PrivateLabel.updateMany({id:row.id,token:ref.token,owner_id:user.id,created_by:user.email,is_active:true},{$set:{is_active:false}});
 if(result?.success!==true||result.updated!==1||result.has_more)throw Error('Revocation could not be verified');
 await checkAccount(api,user);
 const saved=await requireOwnedStorageRecord(api.entities.PrivateLabel,user,row.id,'email');
 if(saved.is_active!==false||saved.owner_id!==user.id)throw Error('Revocation could not be verified');
}

export async function listPrivateLabels(api,user,kind,id){
 if(!Object.hasOwn(routes,kind)||!validId(id))throw Error('Invalid record');
 await checkAccount(api,user);
 await requireOwnedStorageRecord(api.entities[routes[kind][0]],user,id);
 const rows=await readOwnedStorageRecords(api.entities.PrivateLabel,user,{ownerMode:'email',where:{owner_id:user.id,record_kind:kind,record_id:id,is_active:true}});
 await checkAccount(api,user);
 return rows.filter(r=>r.owner_id===user.id&&r.record_kind===kind&&r.record_id===id&&r.is_active===true&&validToken(r.token)).map(r=>({reference:encodePrivateLabel(r.token),created:r.created_date||''}));
}


/** List active private label references across the explicitly enabled kinds.
 * The owned record join is bounded and never returns names for foreign or
 * removed targets. Labels with duplicated tokens are unusable and omitted.
 */
export async function listOwnedPrivateLabelSheetItems(api,user,kinds){
 if(!Array.isArray(kinds)||!kinds.length||kinds.some(kind=>!Object.hasOwn(routes,kind)))throw Error('Invalid label scope');
 const scope=[...new Set(kinds)];
 await checkAccount(api,user);
 const rows=await readOwnedStorageRecords(api.entities.PrivateLabel,user,{ownerMode:'email',where:{owner_id:user.id,is_active:true,record_kind:{$in:scope}}});
 const counts=new Map();
 for(const row of rows)if(validToken(row.token))counts.set(row.token,(counts.get(row.token)||0)+1);
 const safe=rows.filter(row=>row.owner_id===user.id&&row.is_active===true&&scope.includes(row.record_kind)&&validId(row.record_id)&&validToken(row.token)&&counts.get(row.token)===1);
 const items=[];
 for(const kind of scope){
  const candidates=safe.filter(row=>row.record_kind===kind);
  const ids=[...new Set(candidates.map(row=>row.record_id))];
  const owned=new Map();
  for(let i=0;i<ids.length;i+=100){
   await checkAccount(api,user);
   const records=await readOwnedStorageRecords(api.entities[routes[kind][0]],user,{where:{id:{$in:ids.slice(i,i+100)}}});
   for(const record of records)owned.set(record.id,record);
  }
  for(const row of candidates){
   const record=owned.get(row.record_id);
   if(!record)continue;
   items.push({reference:encodePrivateLabel(row.token),kind,recordId:record.id,name:typeof record.name==='string'&&record.name.trim()?record.name.trim():'Unnamed item',created:typeof row.created_date==='string'?row.created_date:''});
  }
 }
 await checkAccount(api,user);
 return items.sort((a,b)=>a.kind.localeCompare(b.kind)||a.name.localeCompare(b.name)||a.created.localeCompare(b.created)||a.reference.localeCompare(b.reference));
}
