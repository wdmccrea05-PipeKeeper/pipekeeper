import React,{useState,useRef} from 'react';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {base44} from '@/api/base44Client';
import {useTranslation} from '@/components/i18n/safeTranslation';
import {createOwnedLocation,assignOwnedLocation} from '@/lib/collection/storageManagement';

export default function StorageAssignment({user,module,records,locations,onSaved}){
 const {t}=useTranslation();
 const [name,setName]=useState(''),[capacity,setCapacity]=useState('');
 const [recordId,setRecordId]=useState(''),[locationId,setLocationId]=useState(''),[revision,setRevision]=useState('');
 const [busy,setBusy]=useState(false),[error,setError]=useState(false);
 const lock=useRef(false);
 const eligible=records.filter(r=>!r.is_archived&&(!r.lifecycle_status||r.lifecycle_status==='active'));
 const targets=locations.filter(l=>[module,'shared'].includes(l.module));
 const selected=eligible.find(r=>r.id===recordId);
 async function save(action){
  if(lock.current)return;
  lock.current=true;setBusy(true);setError(false);
  try{await action();await onSaved();}
  catch{setError(true);}
  finally{lock.current=false;setBusy(false);}
 }
 return <details className="space-y-3 rounded-lg border p-3">
  <summary className="cursor-pointer font-medium">{t('storageZones.manage')}</summary>
  <div className="space-y-2">
   <label className="block text-sm">{t('storageZones.locationName')}<Input value={name} maxLength={120} disabled={busy} onChange={e=>setName(e.target.value)}/></label>
   <label className="block text-sm">{t('storageZones.optionalCapacity')}<Input value={capacity} inputMode="numeric" disabled={busy} onChange={e=>setCapacity(e.target.value)}/></label>
   <Button type="button" disabled={busy||!name.trim()} onClick={()=>save(async()=>{await createOwnedLocation(base44,user,module,name,capacity);setName('');setCapacity('');})}>{t('storageZones.createLocation')}</Button>
  </div>
  <div className="space-y-2">
   <label className="block text-sm">{t('storageZones.chooseRecord')}
    <select className="block w-full rounded border bg-background p-2" disabled={busy} value={recordId} onChange={e=>{const id=e.target.value;setRecordId(id);const row=eligible.find(r=>r.id===id);setRevision(row?.updated_date||'');setLocationId(targets.some(l=>l.id===row?.storage_location_id)?row.storage_location_id:'');}}>
     <option value="">{t('storageZones.chooseRecord')}</option>{eligible.map(r=><option key={r.id} value={r.id}>{r.name||t('storageZones.unnamedRecord')}</option>)}
    </select>
   </label>
   <label className="block text-sm">{t('storageZones.location')}
    <select className="block w-full rounded border bg-background p-2" disabled={busy||!selected} value={locationId} onChange={e=>setLocationId(e.target.value)}>
     <option value="">{t('storageZones.unassigned')}</option>{targets.map(l=><option key={l.id} value={l.id}>{l.name}</option>)}
    </select>
   </label>
   <Button type="button" disabled={busy||!revision||selected?.updated_date!==revision||(selected.storage_location_id||'')===locationId} onClick={()=>save(()=>assignOwnedLocation(base44,user,module,selected.id,locationId,revision))}>{t('storageZones.saveAssignment')}</Button>
  </div>
  {error&&<p role="alert" className="text-sm">{t('storageZones.saveError')}</p>}
 </details>;
}
