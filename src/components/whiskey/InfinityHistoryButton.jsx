import React,{useState,useRef} from 'react';
import {useQuery} from '@tanstack/react-query';
import {createInfinityHistory,appendInfinityHistory} from '@/lib/whiskey/infinityHistoryStore';
import {Button} from '@/components/ui/button';
import {Dialog,DialogContent,DialogTitle} from '@/components/ui/dialog';
import {base44} from '@/api/base44Client';
import {readOwnedStorageRecords} from '@/lib/collection/storageScope';
import {summarizeInfinityBottle} from '@/lib/whiskey/infinityBottle';
export default function InfinityHistoryButton({user}){
 const [open,setOpen]=useState(false);
 const [name,setName]=useState(''),[capacity,setCapacity]=useState(''),[target,setTarget]=useState(null),[component,setComponent]=useState(''),[volume,setVolume]=useState(''),[date,setDate]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(false);const lock=useRef(false);
 const query=useQuery({queryKey:['infinity-history',user?.id,user?.email],enabled:open&&!!user?.id&&!!user?.email,queryFn:async()=>{
  const check=async()=>{const me=await base44.auth.me();if(me?.id!==user.id||me?.email!==user.email)throw Error('Account changed');};
  await check();const rows=await readOwnedStorageRecords(base44.entities.InfinityBottle,user,{ownerMode:'email'});await check();return rows;
 }});
 if(!user?.id||!user.email)return null;
 async function save(action){if(lock.current)return;lock.current=true;setBusy(true);setError(false);try{await action();await query.refetch();}catch{setError(true);}finally{lock.current=false;setBusy(false);}}
 return <><Button variant="outline" onClick={()=>setOpen(true)}>Infinity bottle history</Button><Dialog open={open} onOpenChange={setOpen}><DialogContent className="max-h-[85dvh] overflow-y-auto"><DialogTitle>Infinity bottle history</DialogTitle>
 <p className="text-sm text-muted-foreground">Documented component additions, not measured current contents.</p>
 <div className="space-y-2 border rounded p-3"><label className="block text-sm">Vessel name<input className="block w-full border rounded bg-background p-2" value={name} onChange={e=>setName(e.target.value)} disabled={busy}/></label><label className="block text-sm">Documented capacity (mL, optional)<input className="block w-full border rounded bg-background p-2" type="number" value={capacity} onChange={e=>setCapacity(e.target.value)} disabled={busy}/></label><Button disabled={busy||!name.trim()} onClick={()=>save(async()=>{await createInfinityHistory(base44,user,name,capacity);setName('');setCapacity('');})}>Create history record</Button></div>
 {target&&<div className="space-y-2 border rounded p-3"><p>Document past addition to {target.name}</p><label className="block text-sm">Component name<input className="block w-full border rounded bg-background p-2" value={component} onChange={e=>setComponent(e.target.value)} disabled={busy}/></label><label className="block text-sm">Recorded volume (mL, optional)<input className="block w-full border rounded bg-background p-2" type="number" value={volume} onChange={e=>setVolume(e.target.value)} disabled={busy}/></label><label className="block text-sm">Date of addition<input className="block w-full border rounded bg-background p-2" type="date" value={date} onChange={e=>setDate(e.target.value)} disabled={busy}/></label><Button disabled={busy||!component.trim()||!date} onClick={()=>save(async()=>{await appendInfinityHistory(base44,user,target.id,target.updated_date,{name:component,volume,date});setTarget(null);setComponent('');setVolume('');setDate('');})}>Save historical entry</Button></div>}
 {error&&<p role="alert">Save could not be verified. Refresh history before retrying.</p>}
 {query.isPending&&<p>Loading history…</p>}{query.isError&&<p role="alert">History could not be verified.</p>}
 {query.isSuccess&&!query.data.length&&<p>No documented infinity bottles.</p>}
 {query.isSuccess&&query.data.map(row=>{const model=summarizeInfinityBottle(row);return <details key={row.id} className="rounded border p-3"><summary className="font-medium break-words">{model.name}</summary><p>{model.componentCount} documented additions · {model.totalVolumeMl} mL recorded</p><Button variant="outline" disabled={busy} onClick={()=>{setTarget(row);setComponent('');setVolume('');setDate('');}}>Document past addition</Button>{model.components.map((c,i)=><div key={c.id+':'+i} className="border-t py-2 text-sm break-words">{c.componentName} · {c.volumeMl>0?c.volumeMl+' mL':'Volume unknown'}{c.addedAt?' · '+c.addedAt:''}</div>)}</details>;})}
 </DialogContent></Dialog></>;
}
