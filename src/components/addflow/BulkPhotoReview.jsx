import React,{useState,useRef,useEffect} from 'react';
import {Button} from '@/components/ui/button';
import {analyzeBulkPhotoGroups,validateBulkPhotoGroups,MAX_BULK_ITEMS} from '@/components/identify/bulkPhotoIntake';
export default function BulkPhotoReview({itemType,onResult,onBack,rows:externalRows,onRows}){
 const [groups,setGroups]=useState([]),[localRows,setLocalRows]=useState([]),[busy,setBusy]=useState(false),[error,setError]=useState(false),[progress,setProgress]=useState(0);
 const rows=externalRows??localRows;const setRows=onRows??setLocalRows;
 const request=useRef(null),sequence=useRef(0);
 useEffect(()=>()=>request.current?.abort(),[]);
 async function analyze(){
  if(request.current)return;
  const controller=new AbortController();request.current=controller;setBusy(true);setRows([]);setError(false);setProgress(0);
  try{const result=await analyzeBulkPhotoGroups(groups,{signal:controller.signal,onProgress:p=>setProgress(p.completed)});if(!controller.signal.aborted)setRows(result.results);}
  catch{if(!controller.signal.aborted)setError(true);}
  finally{if(request.current===controller){request.current=null;setBusy(false);}}
 }
 return <div className="p-4 space-y-3">
  <Button variant="outline" onClick={onBack}>Back</Button>
  <h2 className="font-semibold">Identify multiple items</h2>
  <p className="text-sm text-muted-foreground">Add one photo group per physical item. Select up to four views of the same item in each group. Nothing is saved automatically.</p>
  <label className="block text-sm">Add item photos<input type="file" accept="image/*" multiple disabled={busy||groups.length>=MAX_BULK_ITEMS} onChange={e=>{const files=Array.from(e.target.files||[]);e.target.value='';if(!files.length)return;const next=[...groups,{id:globalThis.crypto.randomUUID(),kind:itemType,files}];try{validateBulkPhotoGroups(next);setGroups(next);setRows([]);setError(false);}catch{setError(true);}}}/></label>
  {groups.map((g,i)=><div key={g.id} className="flex flex-wrap gap-2 items-center justify-between"><span>Item {i+1}: {g.files.length} photos</span><Button variant="outline" disabled={busy} onClick={()=>{setGroups(old=>old.filter(x=>x.id!==g.id));setRows([]);}}>Remove</Button></div>)}
  <Button disabled={busy||!groups.length} onClick={analyze}>Identify items</Button>
  {busy&&<><p role="status">{progress} / {groups.length}</p><Button variant="outline" onClick={()=>request.current?.abort()}>Cancel</Button></>}
  {rows.map(row=><div key={row.id} className="border rounded p-2"><p>Item {rows.indexOf(row)+1}: {row.status}</p>{row.status==='review'&&<Button variant="outline" onClick={()=>onResult(row.result,row.id)}>Review candidates</Button>}</div>)}
  {error&&<p role="alert">Check photo limits and try again.</p>}
 </div>;
}
