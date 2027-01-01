import React,{useEffect,useState} from 'react';
import {useTranslation} from '@/components/i18n/safeTranslation';
import {bulkAttachmentLimit} from './bulkPhotoAttachments';

export default function BulkPhotoAttachments({files,kind,selected,onChange,disabled}) {
  const {t}=useTranslation();
  const [previews,setPreviews]=useState([]);
  const limit=bulkAttachmentLimit(kind);
  useEffect(()=>{
    const urls=files.map(file=>{try{return URL.createObjectURL(file);}catch{return '';}});
    setPreviews(urls);
    return ()=>urls.filter(Boolean).forEach(url=>URL.revokeObjectURL(url));
  },[files]);
  if(!files.length)return null;
  return <fieldset className="space-y-2 rounded-xl border border-white/15 p-3" disabled={disabled}>
    <legend className="px-1 text-sm font-medium text-white">{t('intakeQr.keepPhotos')}</legend>
    <p className="text-xs text-white/70">{t('intakeQr.keepPhotosDescription',{count:limit})}</p>
    {files.map((file,i)=>{const checked=selected.includes(file);return <label key={i} className="flex items-center gap-2 text-xs text-white">
      <input type="checkbox" checked={checked} disabled={!checked&&selected.length>=limit} onChange={e=>onChange(files.filter(f=>f===file?e.target.checked:selected.includes(f)))}/>
      {previews[i]&&<img src={previews[i]} alt="" className="h-10 w-10 rounded object-cover"/>}
      <span className="min-w-0 break-all">{file.name}</span>
    </label>;})}
  </fieldset>;
}
