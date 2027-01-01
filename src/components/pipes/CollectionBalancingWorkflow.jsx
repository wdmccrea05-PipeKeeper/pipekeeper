import React,{useState,useRef,useEffect,useMemo} from 'react';
import {Link} from 'react-router-dom';
import {useQueryClient} from '@tanstack/react-query';
import {base44} from '@/api/base44Client';
import {getCanonicalUserProfile} from '@/utils/getCanonicalUserProfile';
import {catalogPreferences} from '@/lib/collection/pipeCatalogPreferences';
import {SPECIALIZATION_GOALS,resolveSpecializationGoal} from '@/lib/collection/specializationGoals';
import {usePipeCatalogPreferences} from '@/hooks/usePipeCatalogPreferences';
import {fetchAllEntities} from '@/lib/base44/fetchAllEntities';
import {loadStrategyRecords} from '@/lib/reports/strategyData';
import {isOwnedStorageRecord} from '@/lib/collection/storageScope';
import {applySpecializationChange} from '@/lib/collection/specialization';
import {createBalancingPlan,balancingFingerprint,validateBalancingSelection,describeRoleReview} from '@/lib/collection/balancingWorkflow';
import {invalidatePipeQueries,invalidateAIQueries} from '@/components/utils/cacheInvalidation';
import {Button} from '@/components/ui/button';
const box='rounded-xl border border-[#b48c4b]/25 bg-black/15 p-4 space-y-3 min-w-0';
function DecisionExplanation({detail,alternative=false,individual}){
  if(!detail)return <p className="text-sm text-[#c4bbab]">A complete comparison could not be calculated for this option. It is not ready to save.</p>;
  return <div className="space-y-3 text-sm leading-relaxed break-words">
    <div><h4 className="font-semibold text-[#e0c99b]">Current state</h4><p>{detail.current}</p></div>
    <div><h4 className="font-semibold text-[#e0c99b]">Proposed state</h4><p>{detail.proposed}</p></div>
    <div><h4 className="font-semibold text-[#e0c99b]">Why this change?</h4>{detail.why.map((v,i)=><p key={i}>{v}</p>)}</div>
    <div><h4 className="font-semibold text-[#e0c99b]">What would be affected?</h4>{detail.impact.map((v,i)=><p key={i}>{v}</p>)}</div>
    <details className="rounded-lg border border-[#b48c4b]/20 p-3"><summary className="cursor-pointer font-semibold text-[#e0c99b]">Other pipes affected or related ({detail.peers.length})</summary><p className="mt-2">{detail.peerSummary}</p>{detail.peers.map(p=><div key={p.id} className="mt-2 border-t border-[#b48c4b]/20 pt-2"><strong>{p.name}</strong><p>{p.reason}</p></div>)}</details>
    <div><h4 className="font-semibold text-[#e0c99b]">History and condition</h4><p>{detail.history}</p></div>
    <p className="text-[#c4bbab]">{detail.status}</p>
    {individual?.explanation?.overall&&<details className="rounded-lg border border-[#b48c4b]/20 p-3"><summary className="cursor-pointer font-semibold text-[#e0c99b]">Overall result if you make only this change</summary><div className="space-y-2 mt-2">{individual.explanation.overall.map((line,i)=><p key={i}>{line}</p>)}</div></details>}
    {alternative&&<p className="text-amber-200">This is a comparison only, not a change you can save from this review.</p>}
  </div>;
}
function TechnicalEvidence({reason,history}){
  return <details className="text-xs text-[#c4bbab]"><summary className="cursor-pointer">Technical evidence and source notes</summary><p className="break-words whitespace-pre-wrap mt-2">{reason}</p>{history?.warning&&<p className="break-words mt-2">{history.warning}</p>}</details>;
}
export default function CollectionBalancingWorkflow({user,onClose,initialGoal=null}){
  const profile=usePipeCatalogPreferences(user), client=useQueryClient();
  const [override,setOverride]=useState(initialGoal&&SPECIALIZATION_GOALS.some(g=>g.id===initialGoal)?initialGoal:''),[plan,setPlan]=useState(null),[selected,setSelected]=useState([]),[ack,setAck]=useState(false),[confirm,setConfirm]=useState(null),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[error,setError]=useState('');
  const lock=useRef(false),confirmRef=useRef(null);
  useEffect(()=>{if(confirm)confirmRef.current?.scrollIntoView?.({behavior:'smooth',block:'nearest'});},[confirm]);
  const goal=resolveSpecializationGoal(override||profile?.specialization_goal);
  const load=async()=>{const account=await base44.auth.me();if(!account?.email||account.email!==user?.email)throw new Error('The current collection could not be verified.');const prefs=await getCanonicalUserProfile({userId:account.id,userEmail:account.email});const data=await loadStrategyRecords(base44.entities,account,{pipekeeper:true},'pipekeeper');data.collectionActivity=await fetchAllEntities(base44.entities.CollectionActivity,{created_by:account.email},'-occurred_at',5000,200,undefined,{strict:true});return {account,data,profile:{...catalogPreferences(account,prefs?.profile),specialization_goal:goal}};};
  const generate=async()=>{if(lock.current)return;lock.current=true;setBusy(true);setError('');setMessage('');setConfirm(null);setPlan(null);setAck(false);try{const input=await load();const next=createBalancingPlan(input.data,input.profile,goal);setPlan(next);setSelected(next.suggestions.filter(s=>!s.verificationRequired).map(s=>s.id));}catch(e){setError(e.message||'Could not generate suggestions.');}finally{lock.current=false;setBusy(false);}};
  const start=ids=>{setConfirm(ids);setAck(false);setError('');};
  const apply=async()=>{if(lock.current||!confirm?.length)return;lock.current=true;setBusy(true);setError('');setMessage('');const applied=[];let attempted=false;
    try{
      const input=await load();
      if(balancingFingerprint(input.data,input.profile)!==plan.fingerprint)throw new Error('Your collection or preferences changed. Generate a fresh review before applying.');
      const chosen=plan.suggestions.filter(s=>confirm.includes(s.id));
      if(chosen.some(s=>s.history.warning||s.verificationRequired)&&!ack)throw new Error('Confirm the documented evidence and acknowledge any condition warnings first.');
      const checked=validateBalancingSelection(input.data,input.profile,chosen);
      if(!checked.ok)throw new Error(checked.reason);
      // Preflight every target before starting a sequential, non-transactional write.
      const targets=await Promise.all(chosen.map(async s=>({s,pipe:await base44.entities.Pipe.get(s.id)})));
      for(const {s,pipe} of targets)if(!isOwnedStorageRecord(pipe,input.account)||pipe.updated_date!==input.data.pipes.find(p=>p.id===s.id)?.updated_date||!pipe.updated_date||JSON.stringify(pipe.focus||[])!==JSON.stringify(s.expected))throw new Error('A target changed since review. Generate fresh suggestions.');
      for(const {s,pipe} of targets){
        attempted=true;
        const fresh=await base44.entities.Pipe.get(s.id);
        if(!isOwnedStorageRecord(fresh,input.account)||fresh.updated_date!==pipe.updated_date||JSON.stringify(fresh.focus||[])!==JSON.stringify(s.expected))throw new Error('A target changed during the update. Review saved records and regenerate.');
        await applySpecializationChange({pipe:fresh,next:s.next,reviewedAccount:input.account,actorEmail:input.account.email,source:'collection_balancing',note:'Goal: '+goal+'; '+s.reason+(s.verificationRequired?' Collector confirmed recorded dimensions, material and blend taxonomy; no matching family history established.':'')+(s.history.warning?' Historical warning acknowledged: '+s.history.warning:'')});
        const verified=await base44.entities.Pipe.get(s.id);
        if(JSON.stringify(verified?.focus)!==JSON.stringify(s.next))throw new Error('A saved designation could not be verified. Review the record before retrying.');
        applied.push(s.name);
      }
      setMessage(applied.length+' designation change(s) saved, verified and recorded in history. Generate a fresh review for the updated collection.');
      setPlan(null);setSelected([]);
    }catch(e){setError((applied.length?'Verified changes: '+applied.join(', ')+'. ':'')+(attempted?'A write may have occurred; review saved records and generate fresh suggestions. ':'')+(e.message||'Could not apply selection.'));if(attempted){setPlan(null);setSelected([]);}}finally{if(attempted){invalidatePipeQueries(client,user?.email);invalidateAIQueries(client,user?.email);client.invalidateQueries({predicate:q=>['rc-pipes','collection-activity','rc-activity'].includes(q.queryKey[0])});}setConfirm(null);setAck(false);setBusy(false);lock.current=false;}};
  const ready=plan?.suggestions||[], warnings=confirm&&ready.filter(s=>confirm.includes(s.id)&&(s.history.warning||s.verificationRequired));
  const preview=useMemo(()=>plan?plan.evaluator.evaluate(plan.suggestions.filter(s=>(confirm||selected).includes(s.id)),{explain:true}):null,[plan,confirm,selected]);
  const independent=useMemo(()=>plan?new Map([...plan.suggestions,...plan.reviewOnly.filter(s=>s.next?.length)].map(s=>[s,plan.evaluator.evaluate([s],{explain:true})])):new Map(),[plan]);
  const detailFor=s=>preview?.explanation?.cards.find(d=>d.id===s.id)||independent.get(s)?.explanation?.cards[0];
  const metrics=preview?.ok?preview:null;
  return <section className={box} aria-label="Collection Balancing and Specialization">
    <div className="flex items-start justify-between gap-3"><div><h2 className="text-lg font-semibold">Balancing &amp; Specialization</h2><p className="text-sm text-[#c4bbab]">Compare all your eligible pipes and blend records, then review suggested changes to your pipe specializations. Nothing is saved until you approve it.</p></div><Button variant="ghost" disabled={busy} onClick={onClose}>Close</Button></div>
    <fieldset disabled={busy} className="space-y-2"><legend className="font-semibold text-base mb-2">What is your goal?</legend><div className="grid grid-cols-1 sm:grid-cols-2 gap-2">{SPECIALIZATION_GOALS.map(g=><label key={g.id} className={'block cursor-pointer rounded-lg p-3 border '+(g.id===goal?'border-[#d0aa66] bg-[#b48c4b]/15':'border-[#b48c4b]/20')}><input type="radio" name="balancing-goal" checked={goal===g.id} onChange={()=>{setOverride(g.id);setPlan(null);setConfirm(null);setMessage('');}} className="mr-2 accent-[#d0aa66]"/><span className="font-semibold">{g.label}</span><p className="text-xs text-[#c4bbab] mt-1">{g.description}</p><p className="text-xs text-[#e0c99b] mt-2 leading-relaxed"><strong>Example:</strong> {g.example}</p></label>)}</div></fieldset>
    <Button disabled={busy||!user?.email} onClick={generate} className="w-full sm:w-auto min-h-11">{busy&&!confirm?'Analyzing collection…':'Create suggestions'}</Button>
    {error&&<p role="alert" className="text-sm text-red-300">{error}</p>}{message&&<p role="status" className="text-sm text-emerald-300">{message}</p>}
    {plan&&<div className="space-y-3"><h3 className="font-semibold">Review suggestions ({ready.length})</h3><p className="text-sm text-[#c4bbab]">Choose the changes you want to keep. The preview below shows how those choices would affect your whole collection. Nothing has been saved.</p>
      {goal==='coverage'&&(!plan.impact?.ok||plan.impact.after.top5===plan.impact.before.top5)&&<p role="status" className="rounded-lg border border-amber-300/30 p-3 text-sm text-amber-200">No ready-to-approve change increases the number of distinct blend records in the top five. Any suggestions below are catalog improvements only for this goal. Review the separate hypothetical options and evidence before changing a family label.</p>}
      {metrics&&<div className="space-y-2 rounded-lg border border-[#b48c4b]/25 p-3 text-sm leading-relaxed"><h4 className="font-semibold">Overall result ({(confirm||selected).length} selected)</h4><p className="text-[#c4bbab]">Here is what the entire collection would look like if you approved these changes.</p>
      {metrics.explanation?.overall.map((line,i)=><p key={i}>{line}</p>)}
      {metrics.addedTop5.length>0&&<p>The following blend records would appear in a top-five list for the first time: {metrics.addedTop5.join(', ')}.</p>}
      {metrics.addedTop3.length>0&&<p>The following blend records would appear in a top-three list for the first time: {metrics.addedTop3.join(', ')}.</p>}
      {metrics.removedTop3.length>0&&<p>The following blend records would no longer appear in any top-three list: {metrics.removedTop3.join(', ')}.</p>}
      </div>}
      {!!ready.length&&!metrics&&<p role="status" className="text-sm text-amber-200">{preview?.reason||'Select a suggestion to see its impact.'}</p>}
      {!ready.length&&<p className="text-sm">No suggested changes could be verified without losing existing collection coverage. Review the alternatives below.</p>}
      {ready.map(s=><article key={s.id} className={box}><label className="flex items-start gap-2 font-semibold"><input type="checkbox" checked={selected.includes(s.id)} disabled={busy||!!confirm} onChange={e=>setSelected(old=>e.target.checked?[...old,s.id]:old.filter(id=>id!==s.id))} className="mt-1 accent-[#d0aa66]"/>{s.name}</label>
      <p className="text-xs text-[#e0c99b]">{s.cutOnly?"Catalog label only — rankings stay the same":"Family label change — rankings recalculated"}</p>
      <p className="text-xs text-[#c4bbab]">{(confirm||selected).includes(s.id)?"Compared with your selected changes.":"Not selected — shown as an individual comparison."}</p>
      <DecisionExplanation detail={detailFor(s)} individual={independent.get(s)}/><TechnicalEvidence reason={s.reason} history={s.history}/>
      {s.verificationRequired&&<p role="note" className="text-sm text-amber-200">Based on documented dimensions and blend labels, not linked history for the proposed family. Verify these records before approving; this option is not preselected.</p>}
      {s.history.warning&&<p className="text-sm text-amber-200" role="note">{s.history.aromaticCaution?'Condition warning: possible residual aroma.':'Condition warning: review the saved journal observations.'} Acknowledge this before saving.</p>}
      <Button variant="outline" disabled={busy||!!confirm} onClick={()=>start([s.id])}>Review &amp; apply this suggestion</Button></article>)}
      {!!ready.length&&<div className="flex flex-wrap gap-2"><Button disabled={busy||!!confirm||!selected.length} onClick={()=>start(selected)}>Review &amp; apply selected ({selected.length})</Button><Button variant="outline" disabled={busy||!!confirm} onClick={()=>start(ready.map(s=>s.id))}>Review &amp; apply all ({ready.length})</Button></div>}
      {!!confirm&&<div ref={confirmRef} className={box} role="region" aria-label="Confirm classification updates"><h4 className="font-semibold">Confirm {confirm.length} record update(s)</h4><ul className="list-disc pl-5 text-sm">{ready.filter(s=>confirm.includes(s.id)).map(s=><li key={s.id}>{s.name}: {s.next.join(', ')}</li>)}</ul><p className="text-sm">The selection will be revalidated with fresh collection records. Updates are saved individually and added to history; a failed update stops the set.</p>{warnings?.length>0&&<label className="flex gap-2 text-sm text-amber-200"><input type="checkbox" checked={ack} onChange={e=>setAck(e.target.checked)} disabled={busy}/>I have checked the recorded evidence for any proposed classification without linked history, and acknowledge any historical condition warnings. Actual residue is unverified.</label>}<div className="flex flex-wrap gap-2"><Button disabled={busy||!metrics||!!warnings?.length&&!ack} onClick={apply}>{busy?'Applying…':'Confirm and save'}</Button><Button variant="outline" disabled={busy} onClick={()=>setConfirm(null)}>Cancel</Button></div></div>}
      {!!plan.reviewOnly.length&&<details className={box}><summary className="cursor-pointer font-semibold">Other possibilities to review ({plan.reviewOnly.length})</summary>{plan.reviewOnly.map((s,i)=><article key={s.id+':'+i} className="border-t border-[#b48c4b]/20 pt-3 space-y-3 text-sm"><h4 className="font-semibold">{s.name}</h4>{s.role?<div className="space-y-2">{describeRoleReview(s.role).map((line,j)=><p key={j}>{line}</p>)}</div>:<><p className="text-amber-200">{s.reviewStatus==='evidence'?'Not ready to approve: supporting evidence needs verification.':'Not included in the selected collection plan. This option is shown separately.'}</p><DecisionExplanation detail={independent.get(s)?.explanation?.cards[0]} alternative/><div className="space-y-1"><h4 className="font-semibold text-[#e0c99b]">If this option were considered alone</h4>{independent.get(s)?.explanation?.overall.map((line,j)=><p key={j}>{line}</p>)}</div></>}<TechnicalEvidence reason={s.reason} history={s.history}/></article>)}</details>}
      <Link to={'/ReportingCenter?report=blend-coverage&module=pipekeeper&goal='+goal} className="text-sm text-[#e0c99b] underline">View supporting collection analysis</Link>
    </div>}
  </section>;
}
