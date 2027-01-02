import React,{useEffect,useMemo,useRef,useState} from 'react';
import {useTranslation} from '@/components/i18n/safeTranslation';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {base44} from '@/api/base44Client';
import {useCurrentUser} from '@/components/hooks/useCurrentUser';
import {useEnabledModules} from '@/components/hooks/useEnabledModules';
import {listOwnedPrivateLabelSheetItems,resolvePrivateLabel} from '@/lib/collection/privateLabelReference';
import {preparePrivateQrSheet} from '@/lib/collection/privateLabelQr';
import {printTobaccoLabels} from '@/lib/collection/tobaccoLabels';
import {downloadPrivateQrSheet} from '@/lib/collection/privateLabelQrPdf';

const TYPES={pipe:['pipekeeper','Pipe'],blend:['pipekeeper','Tobacco blend'],cigar:['cigarkeeper','Cigar'],bottle:['whiskeykeeper','Whiskey'],wine:['winekeeper','Wine']};
export default function CrossModulePrivateLabels(){
 const {authAccount:user}=useCurrentUser();
 if(!user?.id||!user.email)return null;
 return <EnabledPrivateLabels user={user}/>;
}
function EnabledPrivateLabels({user}){
 const {enabledModuleKeys,isLoading}=useEnabledModules();
 const kinds=Object.keys(TYPES).filter(kind=>enabledModuleKeys?.includes(TYPES[kind][0]));
 if(isLoading||!kinds.length)return null;
 return <PrivateLabelSheetSession key={JSON.stringify([user.id,user.email,kinds])} user={user} kinds={kinds}/>;
}

function PrivateLabelSheetSession({user,kinds}){
 const {t}=useTranslation();
 const [rows,setRows]=useState(null),[selected,setSelected]=useState([]),[filter,setFilter]=useState(''),[kind,setKind]=useState(''),[limit,setLimit]=useState(30),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const lock=useRef(false),mounted=useRef(false);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
 const visible=useMemo(()=>(rows||[]).filter(row=>(!kind||row.kind===kind)&&row.name.toLowerCase().includes(filter.trim().toLowerCase())),[rows,kind,filter]);
 async function run(work){if(lock.current)return;lock.current=true;setBusy(true);setError('');try{await work();}catch{setError(t('intakeQr.qrError'));}finally{lock.current=false;setBusy(false);}}
 async function load(){await run(async()=>{setRows(null);setSelected([]);setLimit(30);setRows(await listOwnedPrivateLabelSheetItems(base44,user,kinds));});}
 async function output(action){await run(async()=>{
  const fresh=await listOwnedPrivateLabelSheetItems(base44,user,kinds);
  const valid=new Map(fresh.map(row=>[row.reference,row]));
  const original=new Map((rows||[]).map(row=>[row.reference,row]));
  const html=await preparePrivateQrSheet(selected,async ref=>{
   if(!valid.has(ref)||valid.get(ref).kind!==original.get(ref)?.kind||valid.get(ref).recordId!==original.get(ref)?.recordId)throw Error('Label changed');
   await resolvePrivateLabel(base44,user,ref);
  });
  const account=await base44.auth.me();
  if(!mounted.current||account?.id!==user.id||account?.email!==user.email)throw Error('Account changed');
  action(html);
 });}
 return <details className="rounded-xl border border-[#B48C4B]/30 bg-white/[0.03] p-3 space-y-3 text-[#F5F1E7]">
  <summary className="cursor-pointer font-semibold">{t('intakeQr.qrTitle')}</summary>
  <p className="text-sm text-[#E0D8C8]/85">{t('intakeQr.qrDescription')}</p>
  <Button type="button" variant="outline" disabled={busy} onClick={load}>{rows?t('intakeQr.refreshLabels'):t('intakeQr.loadLabels')}</Button>
  {busy&&<p role="status" className="text-sm">{t('intakeQr.verifying')}</p>}
  {error&&<p role="alert" className="text-sm text-red-300">{error}</p>}
  {rows&&<><div className="grid gap-2 sm:grid-cols-2"><Input aria-label={t('intakeQr.findName')} value={filter} disabled={busy} onChange={e=>{setFilter(e.target.value);setLimit(30);}} placeholder={t('intakeQr.searchName')}/><select aria-label={t('intakeQr.filterTypes')} className="rounded-md border border-[#B48C4B]/35 bg-[#232323] p-2 text-sm text-[#F5F1E7]" value={kind} disabled={busy} onChange={e=>{setKind(e.target.value);setLimit(30);}}><option value="">{t('intakeQr.allTypes')}</option>{kinds.map(k=><option key={k} value={k}>{t('intakeQr.'+k)}</option>)}</select></div>
  <p className="text-sm text-[#E0D8C8]/85">{t('intakeQr.selected',{matches:visible.length,selected:selected.length})}</p>
  {!visible.length&&<p className="text-sm">{t('intakeQr.noLabels')}</p>}
  <ul className="divide-y divide-[#B48C4B]/30">{visible.slice(0,limit).map(row=><li key={row.reference}><label className="flex min-h-11 items-start gap-3 py-2 text-sm"><input type="checkbox" className="mt-1 shrink-0" checked={selected.includes(row.reference)} disabled={busy||(!selected.includes(row.reference)&&selected.length>=120)} onChange={e=>setSelected(old=>e.target.checked?[...old,row.reference]:old.filter(v=>v!==row.reference))}/><span className="min-w-0 break-words"><span className="block font-medium">{row.name}</span><span className="text-[#E0D8C8]/85">{t('intakeQr.'+row.kind)}{row.created?' · '+row.created.slice(0,10):''}{selected.includes(row.reference)?' · '+t('intakeQr.position',{count:selected.indexOf(row.reference)+1}):''}</span></span></label></li>)}</ul>
  {visible.length>limit&&<Button type="button" variant="outline" disabled={busy} onClick={()=>setLimit(n=>n+30)}>{t('intakeQr.more')}</Button>}
  {selected.length>0&&<div className="flex flex-wrap gap-2"><Button type="button" disabled={busy} onClick={()=>output(printTobaccoLabels)}>{t('intakeQr.printSelected',{count:selected.length})}</Button><Button type="button" variant="outline" disabled={busy} onClick={()=>output(downloadPrivateQrSheet)}>{t('intakeQr.saveSheet')} (PDF)</Button><Button variant="ghost" type="button" disabled={busy} onClick={()=>setSelected([])}>{t('intakeQr.clear')}</Button></div>}</>}
 </details>;
}
