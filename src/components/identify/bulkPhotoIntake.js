import {identifyByImage,validateIdentifyImages} from './imageLookup';
export const MAX_BULK_ITEMS=10;
export const MAX_BULK_BYTES=60*1024*1024;
// Each group represents one collector-designated physical item, not one candidate.
export function validateBulkPhotoGroups(groups){
 if(!Array.isArray(groups)||!groups.length||groups.length>MAX_BULK_ITEMS)throw Error('Choose 1–10 item groups');
 const ids=new Set();let bytes=0;
 for(const group of groups){
  if(typeof group?.id!=='string'||!group.id||ids.has(group.id)||!['pipe','blend','cigar','bottle','wine'].includes(group.kind))throw Error('Invalid item group');
  ids.add(group.id);validateIdentifyImages(group.files);
  bytes+=group.files.reduce((sum,file)=>sum+file.size,0);
 }
 if(bytes>MAX_BULK_BYTES)throw Error('Batch exceeds 60 MB');
}
export async function analyzeBulkPhotoGroups(groups,{signal,identify=identifyByImage,onProgress=()=>{}}={}){
 validateBulkPhotoGroups(groups);
 const results=[];
 for(const group of groups){
  if(signal?.aborted)break;
  let row;
  try{
   const result=await identify(group.files,group.kind,{signal});
   if(signal?.aborted)break;
   row={id:group.id,kind:group.kind,status:result?.candidates?.length?'review':'unidentified',result};
  }catch{
   if(signal?.aborted)break;
   row={id:group.id,kind:group.kind,status:'failed'};
  }
  results.push(row);onProgress({completed:results.length,total:groups.length});
 }
 return {results,cancelled:!!signal?.aborted};
}
