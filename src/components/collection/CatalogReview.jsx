import {reconcileRecordedCatalogAudits} from '@/lib/collection/catalogAuditReconcile';
import React, {useEffect,useRef,useState,useMemo} from 'react';
import {FileCheck2, Loader2, Zap} from 'lucide-react';
import {base44} from '@/api/base44Client';
import {Button} from '@/components/ui/button';
import {Dialog,DialogContent,DialogDescription,DialogHeader,DialogTitle} from '@/components/ui/dialog';
import {useTranslation} from '@/components/i18n/safeTranslation';
import {useCurrentUser} from '@/components/hooks/useCurrentUser';
import {useEnabledModules} from '@/components/hooks/useEnabledModules';
import {useQueryClient} from '@tanstack/react-query';
import {persistCatalogSnapshot,loadCatalogSnapshot} from '@/lib/collection/catalogReviewSnapshot';
import {referenceValue} from '@/lib/collection/referenceComparison';
import {CATALOG_KINDS,scanCatalog,commitCatalogProposal,loadCatalogCheck,saveCatalogCheck,catalogCheckDue,CATALOG_RETRY_INTERVAL} from '@/lib/collection/catalogEnrichment';

const storage = () => {try{return window.localStorage;}catch{return null;}};
const displayField = key => key.replaceAll('_',' ').replace(/^./,x=>x.toUpperCase());
const countPending = result => result?.proposals.filter(p=>p.rows.length).length || 0;
// In-flight deduplication for automatic checks when moving between home pages.
const automaticRuns=new Map();

function CatalogReviewBody({account, kinds, target, onEnriched, auto=false, compact=false, schedule=true}){
  const {t}=useTranslation();
  const client=useQueryClient();
  const key=account.id+':'+kinds.join(',')+':'+(target||'all');
  const active=useRef(key);
  active.current=key;
  const mounted=useRef(false);
  const [open,setOpen]=useState(false);
  const [result,setResult]=useState(null);
  const [busy,setBusy]=useState(false);
  const [issue,setIssue]=useState('');
  const [selection,setSelection]=useState({});
  const [variants,setVariants]=useState({});
  const [approved,setApproved]=useState(false);
  const [outcomes,setOutcomes]=useState(null);
  const [remotePending,setRemotePending]=useState(null);
  const [recovery,setRecovery]=useState(null);
  const snapshotGeneration=useRef(0);
  const [check,setCheck]=useState(()=>loadCatalogCheck(storage(),account,kinds));
  const busyRef=useRef(false);
  const applyingRef=useRef(false);
  const openRef=useRef(false);
  const isCurrent=()=>mounted.current&&active.current===key;
  const remember=next=>{saveCatalogCheck(storage(),account,next,kinds); if(isCurrent())setCheck(next);};
  const run=async (background=false)=>{
    if(busyRef.current)return;
    snapshotGeneration.current++;busyRef.current=true;setBusy(true);setIssue('');setSelection({});setVariants({});setApproved(false);setOutcomes(null);
    try{
      let next;
      if(background && automaticRuns.has(key)) next=await automaticRuns.get(key);
      else {
        // Automatic reads can finish as the home route remounts. The service
        // validates the actual account before and after the scan; no writes.
        const task=scanCatalog(base44,account,{kinds,target,isCurrent:background?()=>true:isCurrent});
        if(background)automaticRuns.set(key,task);
        try{next=await task;}finally{if(background&&automaticRuns.get(key)===task)automaticRuns.delete(key);}
      }
      if(!isCurrent())return;
      setResult(next);
      if(!target&&schedule&&next.stats.errors)remember({...loadCatalogCheck(storage(),account,kinds),lastRun:0,retryAfter:Date.now()+CATALOG_RETRY_INTERVAL,pending:countPending(next)});
      if(!target&&schedule&&!next.stats.errors){
        remember({...loadCatalogCheck(storage(),account,kinds),lastRun:next.finishedAt,retryAfter:0,invalidatedAt:0,pending:countPending(next)});
        if(base44.entities?.CatalogReviewSnapshot)try{await persistCatalogSnapshot(base44,account,kinds,next);if(isCurrent())setRemotePending(countPending(next));}catch{/* local schedule remains usable */}
      }
    }catch{if(isCurrent()){setResult(null);setIssue('failed');if(!target&&schedule)remember({...loadCatalogCheck(storage(),account,kinds),lastRun:0,retryAfter:Date.now()+CATALOG_RETRY_INTERVAL});}}
    finally{busyRef.current=false;if(isCurrent())setBusy(false);}
  };
  useEffect(()=>{
    mounted.current=true;
    // Route entry and a subsequent weekly check while the same home stays open.
    const due=()=>{
      if(auto&&schedule&&catalogCheckDue(loadCatalogCheck(storage(),account,kinds))&&!openRef.current&&!busyRef.current)void run(true);
    };
    const generation=snapshotGeneration.current;
    if(!target&&schedule&&base44.entities?.CatalogReviewSnapshot)void loadCatalogSnapshot(base44,account,kinds).then(snapshot=>{if(isCurrent()&&snapshot&&generation===snapshotGeneration.current){const local=loadCatalogCheck(storage(),account,kinds);if(snapshot.finished_at>=Math.max(local.lastRun,local.invalidatedAt||0))setRemotePending(snapshot.record_ids.length);}}).catch(()=>{});
    due();
    const timer=auto?setInterval(due,60*60*1000):null;
    return()=>{mounted.current=false;if(timer)clearInterval(timer);};
  },[key,auto]); // component is keyed by authenticated account and enabled scope
  const toggleOpen=next=>{
    if(applyingRef.current && !next)return;
    openRef.current=next;setOpen(next);
    if(next&&!busyRef.current&&(!result||catalogCheckDue(loadCatalogCheck(storage(),account,kinds))))void run(false);
  };
  const proposals=result?.proposals || [];
  const chosen=proposals.filter(p=>selection[p.key]?.length);
  const fieldCount=chosen.reduce((sum,p)=>sum+selection[p.key].length,0);
  const setField=(p,field,checked)=>{
    setApproved(false);
    setSelection(prev=>({...prev,[p.key]:checked?[...new Set([...(prev[p.key]||[]),field])]:(prev[p.key]||[]).filter(k=>k!==field)}));
  };
  const selectAll=()=>{
    setApproved(false);
    // Never bulk-select an unconfirmed variant, even if the catalog only has one result.
    setSelection(Object.fromEntries(proposals.filter(p=>p.identity==='exact'&&p.rows.length).map(p=>[p.key,p.rows.map(r=>r.key)])));
  };
  const apply=async()=>{
    if(!approved||!fieldCount||busyRef.current)return;
    busyRef.current=true;applyingRef.current=true;setBusy(true);setIssue('');setApproved(false);
    const report={saved:0,failed:0,audit:0,unverified:[]};
    const completed=new Set();
    for(const p of chosen){
      if(!isCurrent())break;
      try{
        const r=await commitCatalogProposal(base44,account,p,{keys:selection[p.key],confirmed:p.identity==='exact'||variants[p.key]===true,isCurrent});
        report.saved++;if(!r.auditSaved)report.audit++;completed.add(p.key);
        if(target)try{await Promise.resolve(onEnriched?.(r.updated));}catch{/* save is already verified */}
      }catch{report.failed++;report.unverified.push(p.name);}
    }
    if(!isCurrent()){busyRef.current=false;applyingRef.current=false;return;}
    setSelection({});setVariants({});setOutcomes(report);
    let remaining=proposals.filter(p=>!completed.has(p.key));
    // Rebuild partial proposals from the saved revision and fresh evidence, not
    // from stale signatures. Never carry approval forward to the new proposal.
    for(const p of chosen.filter(p=>completed.has(p.key)&&selection[p.key].length<p.rows.length)){
      try{
        const refreshed=await scanCatalog(base44,account,{kinds:[p.kind],target:p.recordId,isCurrent});
        if(!isCurrent()){busyRef.current=false;applyingRef.current=false;return;}
        if(refreshed.stats.errors)throw new Error('Catalog unavailable');
        remaining.push(...refreshed.proposals);
      }catch{if(isCurrent())setIssue('failed');}
    }
    if(!isCurrent()){busyRef.current=false;applyingRef.current=false;return;}
    setResult(prev=>prev?{...prev,proposals:remaining}:prev);
    if(!target&&schedule){
      snapshotGeneration.current++;
      remember({...loadCatalogCheck(storage(),account,kinds),lastRun:0,retryAfter:0,invalidatedAt:Date.now(),pending:remaining.filter(p=>p.rows.length).length});
      setRemotePending(remaining.filter(p=>p.rows.length).length);
      // Force a fresh complete scan before publishing another snapshot.
    }
    busyRef.current=false;applyingRef.current=false;
    setBusy(false);
    if(report.saved)void client.invalidateQueries();
  };
  const reconcile=async()=>{
    if(busyRef.current)return;
    busyRef.current=true;setBusy(true);setRecovery(null);
    try{const report=await reconcileRecordedCatalogAudits(base44,account);if(isCurrent())setRecovery(report);}
    catch{if(isCurrent())setRecovery({error:true});}
    finally{busyRef.current=false;if(isCurrent())setBusy(false);}
  };
  const exactCount=proposals.filter(p=>p.identity==='exact'&&p.rows.length).length;
  return <>
    {target?<Button variant="outline" size="sm" className="gap-2 min-h-10" onClick={()=>toggleOpen(true)}>
      <Zap className="w-4 h-4 shrink-0"/>{t('enrichButton.action')}
    </Button>:<div className={compact?'':'rounded-xl border border-[#b48c4b]/30 p-3 bg-[#292c2e] text-[#f5f1e7]'}>
      <Button variant="outline" className="gap-2 w-full sm:w-auto min-h-11 whitespace-normal text-left" onClick={()=>toggleOpen(true)}>
        <FileCheck2 className="w-4 h-4 shrink-0"/>{t('catalogReview.title')}{(result?countPending(result):(remotePending??check.pending))>0?' · '+(result?countPending(result):(remotePending??check.pending)):''}
      </Button>
      {!compact&&<p className="text-xs text-[#d8cbb6] mt-2">{t('catalogReview.launcher')}</p>}
    </div>}
    <Dialog open={open} onOpenChange={toggleOpen}>
      <DialogContent className="w-[calc(100%_-_1.5rem)] max-w-3xl max-h-[85dvh] overflow-y-auto bg-[#292c2e] text-[#f5f1e7] p-4 sm:p-6">
        <DialogHeader><DialogTitle>{t('catalogReview.title')}</DialogTitle>
          <DialogDescription className="text-[#d8cbb6]">{t('catalogReview.description')}</DialogDescription></DialogHeader>
        {!target&&schedule&&<div className="rounded-lg border border-[#b48c4b]/30 p-3 space-y-2">
          <label className="flex items-start gap-3 text-sm cursor-pointer">
            <input type="checkbox" className="h-4 w-4 mt-0.5 shrink-0 accent-[#c69a54]" checked={check.enabled}
              onChange={e=>remember({...check,enabled:e.target.checked})}/><span>{t('catalogReview.periodic')}</span>
          </label>
          <p className="text-xs text-[#d8cbb6]">{t('catalogReview.periodicDetails')}</p>
          {check.lastRun>0&&<p className="text-xs text-[#d8cbb6]">{t('catalogReview.lastCheck')} {new Date(check.lastRun).toLocaleDateString()}</p>}
        </div>}
        <div className="flex flex-wrap gap-2">
          <Button disabled={busy} onClick={()=>run(false)} variant="outline">{t('catalogReview.checkNow')}</Button>
          {exactCount>0&&<Button disabled={busy} variant="outline" onClick={selectAll}>{t('catalogReview.selectAll')}</Button>}
        </div>
        {busy&&<p role="status" className="flex gap-2 items-center text-sm text-[#edcb8f]"><Loader2 className="animate-spin h-4 w-4"/>{t('common.loading')}</p>}
        {issue&&<p role="alert" className="text-sm text-[#edcb8f]">{t('catalogReview.'+issue)}</p>}
        {result&&<div className="space-y-3">
          <p className="text-sm text-[#d8cbb6]">{t('catalogReview.summary',{checked:result.stats.checked,pending:proposals.filter(p=>p.rows.length).length,miss:result.stats.notFound,identity:result.stats.ambiguous+result.stats.identityMismatch,skipped:result.stats.skipped})}</p>
          {result.stats.errors>0&&<p role="alert" className="text-sm text-[#edcb8f]">{t('catalogReview.partial',{count:result.stats.errors})}</p>}
          {!proposals.length&&!issue&&!result.stats.errors&&<p className="text-sm">{t('catalogReview.noChanges')}</p>}
          {proposals.map(p=><section key={p.key} className="rounded-xl border border-[#b48c4b]/30 p-3 space-y-2 break-words">
            <h3 className="font-semibold">{p.name}</h3>
            <p className="text-xs text-[#d8cbb6]">{p.reference.sourceName} · {p.reference.verifiedAt.slice(0,10)} · {p.reference.variant}</p>
            <a href={p.reference.sourceUrl} target="_blank" rel="noopener noreferrer" className="text-sm underline text-[#edcb8f]">{t('catalogComparison.source')}</a>
            {p.identity==='confirmVariant'&&<label className="flex gap-2 text-sm items-start text-[#edcb8f]">
              <input type="checkbox" disabled={busy||!p.rows.length} className="h-4 w-4 mt-1 shrink-0 accent-[#c69a54]" checked={!!variants[p.key]} onChange={e=>{
                const value=e.target.checked;setVariants(v=>({...v,[p.key]:value}));setSelection(s=>({...s,[p.key]:[]}));setApproved(false);
              }}/><span>{t('catalogComparison.confirmVariant')} {t('catalogComparison.confirm')}</span>
            </label>}
            {p.rows.map(row=><label key={row.key} className="flex gap-3 items-start rounded-lg border border-[#b48c4b]/20 p-2 cursor-pointer">
              <input type="checkbox" className="mt-1 h-4 w-4 shrink-0 accent-[#c69a54]" disabled={busy||(p.identity!=='exact'&&!variants[p.key])}
                checked={selection[p.key]?.includes(row.key)||false} onChange={e=>setField(p,row.key,e.target.checked)}/>
              <span className="text-sm min-w-0 flex-1"><span className="block font-semibold">{displayField(row.key)}</span>
                <span className="grid grid-cols-1 sm:grid-cols-2 gap-1 mt-1"><span><span className="block text-xs text-[#d8cbb6]">{t('catalogComparison.current')}</span>{referenceValue(row.current)||t('catalogComparison.unknown')}</span>
                  <span><span className="block text-xs text-[#d8cbb6]">{t('catalogComparison.documented')}</span>{referenceValue(row.proposed)}</span></span></span>
            </label>)}
            {p.observations.length>0&&<details className="text-sm">
              <summary className="cursor-pointer text-[#d8cbb6]">{t('catalogReview.observations',{count:p.observations.length})}</summary>
              {p.observations.map(row=><p key={row.key} className="mt-2 text-xs">{displayField(row.key)}: {referenceValue(row.current,row.unit)||t('catalogComparison.unknown')} → {referenceValue(row.documented,row.unit)||t('catalogComparison.unknown')}. {row.policy==='measurement'?t('catalogComparison.modelMeasurement'):row.unsupported?t('catalogComparison.unsupported'):''}</p>)}
            </details>}
          </section>)}
        </div>}
        {fieldCount>0&&<div className="border-t border-[#b48c4b]/35 pt-3 space-y-3">
          <label className="flex gap-3 text-sm items-start"><input type="checkbox" className="mt-1 h-4 w-4 shrink-0 accent-[#c69a54]" checked={approved} disabled={busy} onChange={e=>setApproved(e.target.checked)}/>{t('catalogReview.approval')}</label>
          <Button className="w-full min-h-11 whitespace-normal" disabled={busy||!approved} onClick={apply}>{t('catalogReview.apply',{count:fieldCount,records:chosen.length})}</Button>
        </div>}
        {!target&&schedule&&base44.entities?.CatalogAuditIntent&&<details className="rounded-lg border border-[#b48c4b]/30 p-3 text-sm">
          <summary className="cursor-pointer">{t('catalogRecovery.title')}</summary>
          <p className="my-2">{t('catalogRecovery.description')}</p>
          <Button disabled={busy} variant="outline" onClick={reconcile}>{t('catalogRecovery.check')}</Button>
          {recovery&&<p role="status" className="mt-2">{recovery.error?t('catalogRecovery.failed'):t('catalogRecovery.result',recovery)}</p>}
        </details>}
        {outcomes&&<div role="status" className="rounded-lg border border-[#b48c4b]/35 p-3 text-sm space-y-2">
          <p>{t('catalogReview.outcome',{saved:outcomes.saved,failed:outcomes.failed})}</p>
          {outcomes.audit>0&&<p className="text-[#edcb8f]">{t('catalogReview.auditWarning',{count:outcomes.audit})}</p>}
          {outcomes.unverified.length>0&&<p className="text-[#edcb8f]">{outcomes.unverified.join(', ')}. {t('catalogReview.retry')}</p>}
          <p>{t('catalogReview.recheck')}</p>
        </div>}
      </DialogContent>
    </Dialog>
  </>;
}
export function RecordCatalogReview({itemType,record,onEnriched}){
  const {authAccount}=useCurrentUser();
  const kinds=useMemo(()=>[itemType],[itemType]);
  if(!authAccount?.id||!authAccount.email||!record?.id||!CATALOG_KINDS[itemType])return null;
  return <CatalogReviewBody key={authAccount.id+':'+itemType+':'+record.id} account={authAccount} kinds={kinds} target={record.id} onEnriched={onEnriched}/>;
}
export function CollectionCatalogReview(props){
  const {authAccount}=useCurrentUser();
  if(!authAccount?.id||!authAccount.email)return null;
  return <EnabledCatalogReview {...props} account={authAccount}/>;
}
function EnabledCatalogReview({account,auto=false,compact=false,moduleFilter=null}){
  const {enabledModuleKeys,isLoading}=useEnabledModules();
  const kinds=useMemo(()=>Object.entries(CATALOG_KINDS).filter(([,v])=>enabledModuleKeys?.includes(v.module)&&(!moduleFilter||moduleFilter===v.module)).map(([kind])=>kind),[enabledModuleKeys,moduleFilter]);
  if(isLoading||!kinds.length)return null;
  return <CatalogReviewBody key={account.id+':'+kinds.join(',')} account={account} kinds={kinds} auto={auto} compact={compact} schedule={!moduleFilter}/>;
}
