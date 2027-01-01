import React,{useState,useRef,useEffect} from 'react';
import {Button} from '@/components/ui/button';
import {analyzeBulkPhotoGroups,validateBulkPhotoGroups,MAX_BULK_ITEMS} from '@/components/identify/bulkPhotoIntake';
import {useTranslation} from '@/components/i18n/safeTranslation';
const statuses={review:'statusReview',unidentified:'statusMissing',failed:'statusFailed'};
export default function BulkPhotoReview({itemType,onResult,onBack,onManual,groups:externalGroups,onGroups,rows:externalRows,onRows}){
 const {t}=useTranslation();
 const [localGroups,setLocalGroups]=useState([]),[localRows,setLocalRows]=useState([]),[busy,setBusy]=useState(false),[error,setError]=useState(''),[progress,setProgress]=useState(null);
 const groups=externalGroups??localGroups,setGroups=onGroups??setLocalGroups;
 const rows=externalRows??localRows,setRows=onRows??setLocalRows;
 const request=useRef(null),mounted=useRef(false);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;request.current?.abort();};},[]);
 const byId=new Map(rows.map(row=>[row.id,row]));
 const pending=groups.filter(group=>!byId.has(group.id));
 const unresolved=groups.filter(group=>['failed','unidentified'].includes(byId.get(group.id)?.status));
 async function analyze(batch){
  if(request.current||!batch.length)return;
  const controller=new AbortController();request.current=controller;setBusy(true);setError('');setProgress({completed:0,total:batch.length});
  try{
   const result=await analyzeBulkPhotoGroups(batch,{signal:controller.signal,onProgress:p=>{if(mounted.current)setProgress(p);}});
   if(mounted.current){
    // Keep completed reviews on cancellation and replace only attempted rows.
    setRows(old=>{const merged=new Map(old.map(row=>[row.id,row]));result.results.forEach(row=>merged.set(row.id,row));return [...merged.values()];});
    if(result.cancelled)setError(t('intakeQr.cancelled'));
   }
  }catch{if(mounted.current&&!controller.signal.aborted)setError(t('intakeQr.connection'));}
  finally{if(request.current===controller){request.current=null;if(mounted.current)setBusy(false);}}
 }
 function add(files){
  if(!files.length)return;
  const next=[...groups,{id:globalThis.crypto.randomUUID(),kind:itemType,files}];
  try{validateBulkPhotoGroups(next);setGroups(next);setError('');}catch{setError(t('intakeQr.limits'));}
 }
 function remove(id){setGroups(old=>old.filter(group=>group.id!==id));setRows(old=>old.filter(row=>row.id!==id));}
 return <div className="p-4 space-y-3">
  <Button variant="outline" disabled={busy} onClick={onBack}>{t('common.back')}</Button>
  <h2 className="font-semibold">{t('intakeQr.bulkTitle')}</h2>
  <p className="text-sm text-muted-foreground">{t('intakeQr.bulkDescription')}</p>
  <label className="block text-sm">{t('intakeQr.addPhotos')}<input className="block max-w-full" type="file" accept="image/*" multiple disabled={busy||groups.length>=MAX_BULK_ITEMS} onChange={e=>{const files=Array.from(e.target.files||[]);e.target.value='';add(files);}}/></label>
  {groups.map((group,i)=>{const row=byId.get(group.id);return <article key={group.id} className="border rounded-lg p-3 space-y-2"><p className="font-medium break-words">{t('intakeQr.itemPhotos',{count:i+1,photos:group.files.length})}</p><p className="text-sm break-words text-muted-foreground">{group.files.map(file=>file.name).filter(Boolean).join(', ')}</p><p className="text-sm">{row?t('intakeQr.'+statuses[row.status]):t('intakeQr.statusReady')}</p><div className="flex flex-wrap gap-2">
   {row?.status==='review'&&<Button variant="outline" disabled={busy} onClick={()=>onResult(row.result,row.id)}>{t('intakeQr.review')}</Button>}
   {row&&['failed','unidentified'].includes(row.status)&&<Button variant="outline" disabled={busy} aria-label={t('intakeQr.retryItemLabel',{count:i+1})} onClick={()=>analyze([group])}>{t('intakeQr.retryItem')}</Button>}
   {onManual&&<Button variant="outline" disabled={busy} onClick={()=>onManual(group.id)}>{t('intakeQr.manual')}</Button>}
   <Button variant="ghost" disabled={busy} onClick={()=>remove(group.id)}>{t('intakeQr.remove')}</Button>
  </div></article>;})}
  <div className="flex flex-wrap gap-2"><Button disabled={busy||!pending.length} onClick={()=>analyze(pending)}>{t('intakeQr.identifyNew',{count:pending.length})}</Button>{unresolved.length>0&&<Button variant="outline" disabled={busy} onClick={()=>analyze(unresolved)}>{t('intakeQr.retryUnresolved',{count:unresolved.length})}</Button>}</div>
  {busy&&<><p role="status">{progress?.completed||0} / {progress?.total||0}</p><Button variant="outline" onClick={()=>request.current?.abort()}>{t('intakeQr.cancel')}</Button></>}
  {error&&<p role="alert">{error}</p>}
 </div>;
}
