import {requireOwnedStorageRecord} from '../collection/storageScope';
async function check(api,user){const me=await api.auth.me();if(!user?.id||!user.email||me?.id!==user.id||me?.email!==user.email)throw Error('Account changed');}
function nameOf(value){const name=typeof value==='string'?value.trim():'';if(!name||name.length>120)throw Error('Invalid name');return name;}
function volumeOf(value){if(value===''||value==null)return null;if(typeof value!=='number'&&(typeof value!=='string'||!/^\d+(?:\.\d+)?$/.test(value.trim())))throw Error('Invalid volume');const n=Number(value);if(!Number.isFinite(n)||n<=0||n>100000)throw Error('Invalid volume');return n;}
export async function createInfinityHistory(api,user,name,capacity){
 const volume=volumeOf(capacity);const draft={name:nameOf(name),...(volume===null?{}:{capacity_ml:volume}),components:[],created_by:user.email};
 await check(api,user);const row=await api.entities.InfinityBottle.create(draft);await check(api,user);
 const saved=await requireOwnedStorageRecord(api.entities.InfinityBottle,user,row.id,'email');
 if(saved.name!==draft.name||(volume!==null&&saved.capacity_ml!==volume)||!Array.isArray(saved.components)||saved.components.length)throw Error('Save not verified');return saved;
}
export async function appendInfinityHistory(api,user,id,revision,component){
 const entry={id:globalThis.crypto.randomUUID(),component_name:nameOf(component.name),volume_ml:volumeOf(component.volume),added_at:component.date};
 if(!/^\d{4}-\d{2}-\d{2}$/.test(entry.added_at)||!Number.isFinite(Date.parse(entry.added_at))||new Date(entry.added_at).toISOString().slice(0,10)!==entry.added_at)throw Error('Invalid date');
 if(entry.volume_ml===null)throw Error('Volume is required');
 const now=new Date();const today=now.getFullYear()+'-'+String(now.getMonth()+1).padStart(2,'0')+'-'+String(now.getDate()).padStart(2,'0');
 if(entry.added_at>today)throw Error('Historical additions cannot be future dated');
 await check(api,user);const entity=api.entities.InfinityBottle;
 const row=await requireOwnedStorageRecord(entity,user,id,'email');
 if(!revision||row.updated_date!==revision)throw Error('History changed');
 const components=[...(row.components||[]),entry];
 await check(api,user);
 const result=await entity.updateMany({id,created_by:user.email,updated_date:revision},{$set:{components}});
 if(result?.success!==true||result.updated!==1||result.has_more)throw Error('History changed or save not verified');
 await check(api,user);const saved=await requireOwnedStorageRecord(entity,user,id,'email');
 if(!saved.components?.some(c=>c.id===entry.id&&c.component_name===entry.component_name&&c.volume_ml===entry.volume_ml&&c.added_at===entry.added_at))throw Error('Save not verified');
 return saved;
}
