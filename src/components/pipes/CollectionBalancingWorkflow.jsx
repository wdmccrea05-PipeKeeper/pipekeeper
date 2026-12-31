import React,{useState,useRef,useEffect} from 'react';
import {Link} from 'react-router-dom';
import {useQueryClient} from '@tanstack/react-query';
import {base44} from '@/api/base44Client';
import {getCanonicalUserProfile} from '@/utils/getCanonicalUserProfile';
import {catalogPreferences} from '@/lib/collection/pipeCatalogPreferences';
import {SPECIALIZATION_GOALS,resolveSpecializationGoal} from '@/lib/collection/specializationGoals';
import {usePipeCatalogPreferences} from '@/hooks/usePipeCatalogPreferences';
import {fetchAllEntities} from '@/lib/base44/fetchAllEntities';
import {loadStrategyRecords} from '@/lib/reports/strategyData';
import {applySpecializationChange} from '@/lib/collection/specialization';
import {createBalancingPlan,balancingFingerprint,validateBalancingSelection} from '@/lib/collection/balancingWorkflow';
import {invalidatePipeQueries,invalidateAIQueries} from '@/components/utils/cacheInvalidation';
import {Button} from '@/components/ui/button';
const box='rounded-xl border border-[#b48c4b]/25 bg-black/15 p-4 space-y-3 min-w-0';
export default function CollectionBalancingWorkflow({user,onClose}){
  const profile=usePipeCatalogPreferences(user), client=useQueryClient();
  const [override,setOverride]=useState(''),[plan,setPlan]=useState(null),[selected,setSelected]=useState([]),[ack,setAck]=useState(false),[confirm,setConfirm]=useState(null),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[error,setError]=useState('');
  const lock=useRef(false),confirmRef=useRef(null);
  useEffect(()=>{if(confirm)confirmRef.current?.scrollIntoView({behavior:'smooth',block:'nearest'});},[confirm]);
  const goal=resolveSpecializationGoal(override||profile?.specialization_goal);
  const load=async()=>{const account=await base44.auth.me();if(!account?.email||account.email!==user?.email)throw new Error('The current collection could not be verified.');const prefs=await getCanonicalUserProfile({userId:account.id,userEmail:account.email});const data=await loadStrategyRecords(base44.entities,account,{pipekeeper:true},'pipekeeper');data.collectionActivity=await fetchAllEntities(base44.entities.CollectionActivity,{created_by:account.email},'-occurred_at',5000,200,undefined,{strict:true});return {account,data,profile:{...catalogPreferences(account,prefs?.profile),specialization_goal:goal}};};
  const generate=async()=>{if(lock.current)return;lock.current=true;setBusy(true);setError('');setMessage('');setConfirm(null);setPlan(null);setAck(false);try{const input=await load();const next=createBalancingPlan(input.data,input.profile,goal);setPlan(next);setSelected(next.suggestions.map(s=>s.id));}catch(e){setError(e.message||'Could not generate suggestions.');}finally{lock.current=false;setBusy(false);}};
  const start=ids=>{setConfirm(ids);setAck(false);setError('');};
  const apply=async()=>{if(lock.current||!confirm?.length)return;lock.current=true;setBusy(true);setError('');setMessage('');const applied=[];let attempted=false;
    try{
      const input=await load();
      if(balancingFingerprint(input.data,input.profile)!==plan.fingerprint)throw new Error('Your collection or preferences changed. Generate a fresh review before applying.');
      const chosen=plan.suggestions.filter(s=>confirm.includes(s.id));
      if(chosen.some(s=>s.history.warning)&&!ack)throw new Error('Acknowledge the historical condition warnings first.');
      const checked=validateBalancingSelection(input.data,input.profile,chosen);
      if(!checked.ok)throw new Error(checked.reason);
      // Preflight every target before starting a sequential, non-transactional write.
      const targets=await Promise.all(chosen.map(async s=>({s,pipe:await base44.entities.Pipe.get(s.id)})));
      for(const {s,pipe} of targets)if(!pipe||pipe.created_by!==input.account.email||JSON.stringify(pipe.focus||[])!==JSON.stringify(s.expected))throw new Error('A target changed since review. Generate fresh suggestions.');
      for(const {s,pipe} of targets){
        attempted=true;
        const fresh=await base44.entities.Pipe.get(s.id);
        if(!fresh||fresh.created_by!==input.account.email||JSON.stringify(fresh.focus||[])!==JSON.stringify(s.expected))throw new Error('A target changed during the update. Review saved records and regenerate.');
        await applySpecializationChange({pipe:fresh,next:s.next,actorEmail:input.account.email,source:'collection_balancing',note:'Goal: '+goal+'; '+s.reason+(s.history.warning?' Historical warning acknowledged: '+s.history.warning:'')});
        const verified=await base44.entities.Pipe.get(s.id);
        if(JSON.stringify(verified?.focus)!==JSON.stringify(s.next))throw new Error('A saved designation could not be verified. Review the record before retrying.');
        applied.push(s.name);
      }
      setMessage(applied.length+' designation change(s) saved, verified and recorded in history. Generate a fresh review for the updated collection.');
      setPlan(null);setSelected([]);
    }catch(e){setError((applied.length?'Verified changes: '+applied.join(', ')+'. ':'')+(attempted?'A write may have occurred; review saved records and generate fresh suggestions. ':'')+(e.message||'Could not apply selection.'));if(attempted){setPlan(null);setSelected([]);}}finally{if(attempted){invalidatePipeQueries(client,user?.email);invalidateAIQueries(client,user?.email);client.invalidateQueries({predicate:q=>['rc-pipes','collection-activity','rc-activity'].includes(q.queryKey[0])});}setConfirm(null);setAck(false);setBusy(false);lock.current=false;}};
  const ready=plan?.suggestions||[], warnings=confirm&&ready.filter(s=>confirm.includes(s.id)&&s.history.warning);
  return <section className={box} aria-label="Collection Balancing and Specialization">
    <div className="flex items-start justify-between gap-3"><div><h2 className="text-lg font-semibold">Balancing &amp; Specialization</h2><p className="text-sm text-[#c4bbab]">Review the entire eligible collection and approve documented classification changes.</p></div><Button variant="ghost" disabled={busy} onClick={onClose}>Close</Button></div>
    <fieldset disabled={busy} className="space-y-2"><legend className="font-semibold text-base mb-2">What is your goal?</legend><div className="grid grid-cols-1 sm:grid-cols-2 gap-2">{SPECIALIZATION_GOALS.map(g=><label key={g.id} className={'block cursor-pointer rounded-lg p-3 border '+(g.id===goal?'border-[#d0aa66] bg-[#b48c4b]/15':'border-[#b48c4b]/20')}><input type="radio" name="balancing-goal" checked={goal===g.id} onChange={()=>{setOverride(g.id);setPlan(null);setConfirm(null);setMessage('');}} className="mr-2 accent-[#d0aa66]"/><span className="font-semibold">{g.label}</span><p className="text-xs text-[#c4bbab] mt-1">{g.description}</p></label>)}</div></fieldset>
    <Button disabled={busy||!user?.email} onClick={generate} className="w-full sm:w-auto min-h-11">{busy&&!confirm?'Analyzing collection…':'Create suggestions'}</Button>
    {error&&<p role="alert" className="text-sm text-red-300">{error}</p>}{message&&<p role="status" className="text-sm text-emerald-300">{message}</p>}
    {plan&&<div className="space-y-3"><h3 className="font-semibold">Review suggestions ({ready.length})</h3><p className="text-sm text-[#c4bbab]">Changes are unapproved until you confirm. The set has been checked together against the entire collection.</p>
      {plan.impact?.ok&&<div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-sm"><div>Top-five records<br/><strong>{plan.impact.before.top5} → {plan.impact.after.top5}</strong></div><div>Compatible records<br/><strong>{plan.impact.before.covered} → {plan.impact.after.covered}</strong></div><div>Strong records<br/><strong>{plan.impact.before.strong} → {plan.impact.after.strong}</strong></div><div>Category links<br/><strong>{plan.impact.before.designated} → {plan.impact.after.designated}</strong></div></div>}
      {!ready.length&&<p className="text-sm">No verified, no-loss changes can be applied with the current evidence. Review the alternatives below.</p>}
      {ready.map(s=><article key={s.id} className={box}><label className="flex items-start gap-2 font-semibold"><input type="checkbox" checked={selected.includes(s.id)} disabled={busy||!!confirm} onChange={e=>setSelected(old=>e.target.checked?[...old,s.id]:old.filter(id=>id!==s.id))} className="mt-1 accent-[#d0aa66]"/>{s.name}</label><p className="text-sm"><span className="text-[#c4bbab]">Current:</span> {s.expected.join(', ')||'Unassigned'}</p><p className="text-sm"><span className="text-[#c4bbab]">Proposed:</span> {s.next.join(', ')}</p><details className="text-sm"><summary className="cursor-pointer font-medium text-[#e0c99b]">Why this suggestion?</summary><p className="break-words mt-2">{s.reason}</p></details><p className="text-xs text-[#c4bbab]">Recorded history: {s.history.logs} linked record(s). {s.history.uncertainty}</p>{s.history.warning&&<p className="text-sm text-amber-200" role="note">{s.history.warning}</p>}<Button variant="outline" disabled={busy||!!confirm} onClick={()=>start([s.id])}>Review &amp; apply this suggestion</Button></article>)}
      {!!ready.length&&<div className="flex flex-wrap gap-2"><Button disabled={busy||!!confirm||!selected.length} onClick={()=>start(selected)}>Review &amp; apply selected ({selected.length})</Button><Button variant="outline" disabled={busy||!!confirm} onClick={()=>start(ready.map(s=>s.id))}>Review &amp; apply all ({ready.length})</Button></div>}
      {!!confirm&&<div ref={confirmRef} className={box} role="region" aria-label="Confirm classification updates"><h4 className="font-semibold">Confirm {confirm.length} record update(s)</h4><ul className="list-disc pl-5 text-sm">{ready.filter(s=>confirm.includes(s.id)).map(s=><li key={s.id}>{s.name}: {s.next.join(', ')}</li>)}</ul><p className="text-sm">The selection will be revalidated with fresh collection records. Updates are saved individually and added to history; a failed update stops the set.</p>{warnings?.length>0&&<label className="flex gap-2 text-sm text-amber-200"><input type="checkbox" checked={ack} onChange={e=>setAck(e.target.checked)} disabled={busy}/>I acknowledge the historical condition warnings and that actual residue is unverified.</label>}<div className="flex flex-wrap gap-2"><Button disabled={busy||!!warnings?.length&&!ack} onClick={apply}>{busy?'Applying…':'Confirm and save'}</Button><Button variant="outline" disabled={busy} onClick={()=>setConfirm(null)}>Cancel</Button></div></div>}
      {!!plan.reviewOnly.length&&<details className={box}><summary className="cursor-pointer font-semibold">Evidence review only ({plan.reviewOnly.length})</summary>{plan.reviewOnly.map((s,i)=><div key={s.id+':'+i} className="border-t border-[#b48c4b]/20 pt-2 text-sm"><strong>{s.name}</strong><p>{s.next?.join(', ')}</p><p className="text-[#c4bbab]">{s.reason}</p>{s.history?.warning&&<p className="text-amber-200">{s.history.warning}</p>}</div>)}</details>}
      <Link to={'/ReportingCenter?report=blend-coverage&module=pipekeeper&goal='+goal} className="text-sm text-[#e0c99b] underline">View supporting collection analysis</Link>
    </div>}
  </section>;
}
