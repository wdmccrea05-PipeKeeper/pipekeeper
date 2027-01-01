// Private label references are locators, never authorization credentials.
// No names, account identifiers, values or collection details are encoded.
import {requireOwnedStorageRecord} from './storageScope.js';
const routes=Object.freeze({pipe:['Pipe','PipeDetail'],cigar:['Cigar','CigarDetail'],bottle:['Bottle','BottleDetail'],wine:['Wine','WineDetail'],blend:['TobaccoBlend','TobaccoDetail']});
const validId=id=>typeof id==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(id);
export function encodePrivateLabel(kind,id){
 if(!Object.hasOwn(routes,kind)||!validId(id))throw Error('Invalid label reference');
 return 'ck:v1:'+kind+':'+id;
}
export function parsePrivateLabel(value){
 if(typeof value!=='string'||value.length>160)return null;
 const parts=value.split(':');
 if(parts.length!==4||parts[0]!=='ck'||parts[1]!=='v1'||!Object.hasOwn(routes,parts[2])||!validId(parts[3]))return null;
 return {kind:parts[2],id:parts[3]};
}
export async function resolvePrivateLabel(api,user,value){
 const ref=parsePrivateLabel(value);
 if(!ref||!user?.id||!user.email)throw Error('Label unavailable');
 const check=async()=>{const current=await api.auth.me();if(current?.id!==user.id||current?.email!==user.email)throw Error('Label unavailable');};
 await check();
 const [entity,route]=routes[ref.kind];
 try{
  await requireOwnedStorageRecord(api.entities[entity],user,ref.id);
  await check();
  return '/'+route+'?id='+encodeURIComponent(ref.id);
 }catch{throw Error('Label unavailable');}
}
