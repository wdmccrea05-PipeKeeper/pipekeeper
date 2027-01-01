import React,{useState} from 'react';
import {useQuery} from '@tanstack/react-query';
import {Button} from '@/components/ui/button';
import {Dialog,DialogContent,DialogTitle} from '@/components/ui/dialog';
import {base44} from '@/api/base44Client';
import {readOwnedStorageRecords} from '@/lib/collection/storageScope';
import {summarizeInfinityBottle} from '@/lib/whiskey/infinityBottle';
export default function InfinityHistoryButton({user}){
 const [open,setOpen]=useState(false);
 const query=useQuery({queryKey:['infinity-history',user?.id,user?.email],enabled:open&&!!user?.id&&!!user?.email,queryFn:async()=>{
  const check=async()=>{const me=await base44.auth.me();if(me?.id!==user.id||me?.email!==user.email)throw Error('Account changed');};
  await check();const rows=await readOwnedStorageRecords(base44.entities.InfinityBottle,user,{ownerMode:'email'});await check();return rows;
 }});
 if(!user?.id||!user.email)return null;
 return <><Button variant="outline" onClick={()=>setOpen(true)}>Infinity bottle history</Button><Dialog open={open} onOpenChange={setOpen}><DialogContent className="max-h-[85dvh] overflow-y-auto"><DialogTitle>Infinity bottle history</DialogTitle>
 <p className="text-sm text-muted-foreground">Documented component additions, not measured current contents.</p>
 {query.isPending&&<p>Loading history…</p>}{query.isError&&<p role="alert">History could not be verified.</p>}
 {query.isSuccess&&!query.data.length&&<p>No documented infinity bottles.</p>}
 {query.isSuccess&&query.data.map(row=>{const model=summarizeInfinityBottle(row);return <details key={row.id} className="rounded border p-3"><summary className="font-medium break-words">{model.name}</summary><p>{model.componentCount} documented additions · {model.totalVolumeMl} mL recorded</p>{model.components.map((c,i)=><div key={c.id+':'+i} className="border-t py-2 text-sm break-words">{c.componentName} · {c.volumeMl>0?c.volumeMl+' mL':'Volume unknown'}{c.addedAt?' · '+c.addedAt:''}</div>)}</details>;})}
 </DialogContent></Dialog></>;
}
