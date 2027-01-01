import {uploadUserPhoto} from '@/lib/images/imageUploadService';
import {validateIdentifyImages} from '@/components/identify/imageLookup';

export function bulkAttachmentLimit(kind) {
  return ['blend','bottle'].includes(kind) ? 2 : 4;
}

export function initialBulkPhotoSelection(files,kind) {
  return Array.isArray(files) ? files.slice(0,bulkAttachmentLimit(kind)) : [];
}

/** Only explicitly selected originals become record photos. Identification
 * responses/temporary signed URLs are never stored or promoted to a catalogue. */
export async function uploadBulkPhotoAttachments(kind, files, {name, upload=uploadUserPhoto, cache=new Map(), verifyOwner=async()=>{}}={}) {
  if(!files?.length)return {};
  validateIdentifyImages(files);
  if(files.length>bulkAttachmentLimit(kind)||new Set(files).size!==files.length)throw Error('Invalid photo selection');
  const urls=[];
  for(const file of files){
    await verifyOwner();
    let url=cache.get(file);
    if(!url){
      const res=await upload(file,{entityType:kind,name});
      if(!res?.ok||!res.fileUrl)throw Error(res?.error||'Photo upload failed');
      try { const parsed=new URL(res.fileUrl);if(parsed.protocol!=='https:'||parsed.username||parsed.password)throw Error(); }
      catch {throw Error('Invalid record photo URL');}
      url=res.fileUrl;cache.set(file,url);
    }
    urls.push(url);
  }
  await verifyOwner();
  return {photos:urls,...(kind==='blend'?{logo:urls[0],photo:urls[0]}:kind==='bottle'?{photo:urls[0]}:{})};
}

/** Re-selecting/replacing the primary photo must not drop other saved views. */
export function photosWithPrimary(photos, primary, kind) {
  return [...new Set([primary,...(Array.isArray(photos)?photos:[])].filter(Boolean))].slice(0,kind==='pipe'?5:['blend','bottle'].includes(kind)?2:undefined);
}
