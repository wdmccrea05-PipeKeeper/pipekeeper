import React,{useState,useRef,useCallback} from 'react';
import {useTranslation} from '@/components/i18n/safeTranslation';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {base44} from '@/api/base44Client';
import {useCurrentUser} from '@/components/hooks/useCurrentUser';
import {createPrivateLabel,resolvePrivateLabel,revokePrivateLabel,listPrivateLabels} from '@/lib/collection/privateLabelReference';
import BarcodeScannerModal,{canAttemptLiveBarcodeScan} from '@/components/identify/BarcodeScannerModal';
import {parsePrivateLabel} from '@/lib/collection/privateLabelReference';
import {printTobaccoLabels} from '@/lib/collection/tobaccoLabels';
import {downloadPrivateQrSheet} from '@/lib/collection/privateLabelQrPdf';
import {renderPrivateLabelQr,preparePrivateQrSheet} from '@/lib/collection/privateLabelQr';
const kinds={'/PipeDetail':'pipe','/CigarDetail':'cigar','/BottleDetail':'bottle','/WineDetail':'wine','/TobaccoDetail':'blend'};
export default function PrivateLabelPanel(props){
 const {authAccount:user}=useCurrentUser();
 if(!user?.id||!user.email)return null;
 return <PrivateLabelSession key={JSON.stringify([user.id,user.email,props.detailPath])} {...props} user={user}/>;
}
function PrivateLabelSession({model,detailPath,user}){
 const {t}=useTranslation();
 const [id,setId]=useState(''),[code,setCode]=useState(''),[image,setImage]=useState(''),[lookup,setLookup]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(false);
 const [history,setHistory]=useState([]),[selected,setSelected]=useState([]),[sheet,setSheet]=useState('');
 const lock=useRef(false);
 const [scanning,setScanning]=useState(false);
 const closeScan=useCallback(()=>setScanning(false),[]);
 const acceptScan=useCallback(value=>{setScanning(false);if(parsePrivateLabel(value)){setLookup(value);setError(false);}else setError(true);},[]);
 const kind=kinds[detailPath];
 const records=[...new Map(model.groups.flatMap(g=>g.records).filter(r=>r.id).map(r=>[r.id,r])).values()];
 if(!kind||!user?.id||!user.email)return null;
 async function run(action){
  if(lock.current)return;
  lock.current=true;setBusy(true);setError(false);
  try{await action();}catch{setError(true);}finally{lock.current=false;setBusy(false);}
 }
 return <details className="rounded-lg border p-3 space-y-2">
  <summary className="cursor-pointer font-medium">Private QR labels</summary>
  <p className="text-sm text-muted-foreground">Only the signed-in owner can open a record using its label. Select labels from multiple items to prepare one sheet.</p>
  <label className="block text-sm">Collection item<select className="block w-full rounded border bg-background p-2" value={id} disabled={busy} onChange={e=>{setId(e.target.value);setHistory([]);setSheet('');setCode('');setImage('');}}>
   <option value="">Choose item</option>{records.map(r=><option key={r.id} value={r.id}>{r.name||'Unnamed item'}</option>)}
  </select></label>
  <Button type="button" disabled={busy||!records.some(r=>r.id===id)} onClick={()=>run(async()=>{setCode('');setImage('');const value=await createPrivateLabel(base44,user,kind,id);setCode(value);setImage(await renderPrivateLabelQr(value));})}>Create private QR label</Button>
  <Button type="button" variant="outline" disabled={busy||!id} onClick={()=>run(async()=>{setSheet('');setHistory(await listPrivateLabels(base44,user,kind,id));})}>{t('intakeQr.loadLabels')}</Button>
  {history.map((row,i)=><div key={row.reference} className="flex items-center gap-2"><input type="checkbox" aria-label={'Select label '+(i+1)} checked={selected.includes(row.reference)} disabled={busy||(!selected.includes(row.reference)&&selected.length>=120)} onChange={e=>{setSheet('');setSelected(old=>e.target.checked?[...old,row.reference]:old.filter(v=>v!==row.reference));}}/><Button key={row.reference} type="button" variant="outline" disabled={busy} onClick={()=>run(async()=>{setCode(row.reference);setImage(await renderPrivateLabelQr(row.reference));})}>Label {i+1} {row.created.slice(0,10)}</Button></div>)}
  {selected.length>0&&<div className="flex flex-wrap gap-2"><Button type="button" variant="outline" disabled={busy} onClick={()=>{setSelected([]);setSheet('');}}>Clear selection ({selected.length})</Button><Button type="button" disabled={busy} onClick={()=>run(async()=>{setSheet('');setSheet(await preparePrivateQrSheet(selected,ref=>resolvePrivateLabel(base44,user,ref)));})}>Prepare selected QR labels ({selected.length})</Button></div>}
  {sheet&&<div className="flex flex-wrap gap-2"><Button type="button" disabled={busy} onClick={()=>run(async()=>printTobaccoLabels(await preparePrivateQrSheet(selected,ref=>resolvePrivateLabel(base44,user,ref))))}>{t('intakeQr.printLabels')}</Button><Button type="button" disabled={busy} variant="outline" onClick={()=>run(async()=>downloadPrivateQrSheet(await preparePrivateQrSheet(selected,ref=>resolvePrivateLabel(base44,user,ref))))}>{t('intakeQr.saveLabels')} (PDF)</Button></div>}
  {code&&<div className="space-y-2">
   {image&&<><img src={image} alt="Private QR label" className="w-40 max-w-full bg-white"/><a className="block underline" href={image} download="collectionkeeper-private-label.png">Save QR image</a></>}
   {image&&<div className="flex flex-wrap gap-2"><Button type="button" variant="outline" onClick={()=>run(async()=>printTobaccoLabels(await preparePrivateQrSheet([code],ref=>resolvePrivateLabel(base44,user,ref))))}>Print QR label</Button><Button type="button" variant="outline" onClick={()=>run(async()=>downloadPrivateQrSheet(await preparePrivateQrSheet([code],ref=>resolvePrivateLabel(base44,user,ref))))}>Save printable label (PDF)</Button></div>}
   <Input readOnly value={code} aria-label="Private label reference"/>
   <Button type="button" variant="outline" disabled={busy} onClick={()=>run(async()=>{await revokePrivateLabel(base44,user,code);setHistory(rows=>rows.filter(r=>r.reference!==code));setSelected(old=>old.filter(v=>v!==code));setSheet('');setCode('');setImage('');})}>Revoke this label</Button>
  </div>}
  <label className="block text-sm">Open private label<Input value={lookup} disabled={busy} onChange={e=>setLookup(e.target.value)} placeholder="ck:v2:…"/></label>
  {canAttemptLiveBarcodeScan()&&<Button type="button" variant="outline" disabled={busy} onClick={()=>setScanning(true)}>Scan QR label</Button>}
  {scanning&&<BarcodeScannerModal open={scanning} onDetected={acceptScan} onClose={closeScan}/>}
  <Button type="button" disabled={busy||!lookup.trim()} onClick={()=>run(async()=>{const route=await resolvePrivateLabel(base44,user,lookup.trim());window.location.assign(route);})}>{t('intakeQr.openRecord')}</Button>
  {error&&<p role="alert" className="text-sm">Label action could not be verified. Refresh before retrying.</p>}
 </details>;
}
