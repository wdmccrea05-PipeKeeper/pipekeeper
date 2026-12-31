import React,{useState,useEffect,useRef} from 'react';
import {BookOpen} from 'lucide-react';
import {BEGINNER_GUIDES} from './beginnerGuides';
import {beginnerStore} from './useBeginnerProgress';
import {Button} from '@/components/ui/button';
import {useTranslation} from '@/components/i18n/safeTranslation';

export default function BeginnerOnboardingChoice({account,modules,onContinue}){
  const {t,lang}=useTranslation();
  const [selected,setSelected]=useState(()=>new Set(modules.filter(m=>beginnerStore(account,m).local().selected)));
  const [loading,setLoading]=useState(true),[saving,setSaving]=useState(false),[warning,setWarning]=useState(false);
  const lock=useRef(false),identity=account?.id||account?.email,moduleKey=modules.join('|');
  useEffect(()=>{let active=true;setLoading(true);Promise.all(modules.map(async m=>[m,await beginnerStore(account,m).load()])).then(results=>{if(!active)return;setSelected(new Set(results.filter(([,r])=>r.progress.selected).map(([m])=>m)));setLoading(false);});return()=>{active=false;};},[identity,account?.beginnerLegacyProfileId,moduleKey]);
  const finish=async choices=>{if(lock.current||loading)return;lock.current=true;setSaving(true);const results=await Promise.all(modules.map(m=>beginnerStore(account,m).change({kind:'select',value:choices.has(m)})));setSaving(false);lock.current=false;if(results.some(r=>r.status!=='synced')){setWarning(true);return;}onContinue();};
  return <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 sm:p-5" role="dialog" aria-modal="true" aria-labelledby="beginner-onboarding-title">
    <div className="w-full max-w-xl max-h-[90dvh] overflow-y-auto rounded-2xl border border-[#b48c4b]/40 bg-[#211d19] text-[#f5f1e7] p-5 sm:p-6 space-y-4">
      <BookOpen className="w-7 h-7 text-[#e0c99b]"/><h2 id="beginner-onboarding-title" className="text-2xl font-bold">{t('beginner.onboardingTitle','New to collecting?')}</h2>
      <p className="text-sm text-[#e0d8c8]">{t('beginner.onboardingIntro','Choose the optional beginner guides you want to explore. They stay available in Help, with a restartable checklist. You can skip them or explore more than one.')}</p>
      {modules.map(m=>{const g=BEGINNER_GUIDES[m],checked=selected.has(m);return <div key={m} className="rounded-xl p-3 border border-[#b48c4b]/30">
        <label className="flex gap-3 items-start"><input type="checkbox" className="w-5 h-5 mt-1 accent-[#c6a15b]" disabled={loading||saving} checked={checked} onChange={e=>setSelected(prev=>{const next=new Set(prev);if(e.target.checked)next.add(m);else next.delete(m);return next;})}/><span><span className="font-semibold block">{t('beginner.'+m+'.title',g.title)}</span><span className="text-sm text-[#e0d8c8]">{t('beginner.newTo','I’m new to')} {g.name}</span></span></label>
        {checked&&<div className="mt-3 text-sm space-y-2 text-[#e0d8c8]">{lang&&lang!=='en'&&<p className="text-xs text-amber-200">{t('beginner.englishNotice','Detailed educational text is currently available in English.')}</p>}<p>{g.summary}</p><ul className="list-disc pl-5">{g.tasks.map(t=><li key={t.id}>{t.title}</li>)}</ul><p>{t('beginner.openGuide','Open the full guide from the module dashboard or Help Center after setup.')}</p></div>}
      </div>;})}
      {loading&&<p role="status" className="text-sm">{t('beginner.syncing','Checking account progress…')}</p>}{warning&&<div role="status" className="text-sm text-amber-200"><p>{t('beginner.onboardingSyncWarning','Account sync is unavailable. Local choices are preserved where device storage is available. You can continue and revisit the guides later.')}</p><Button type="button" variant="outline" disabled={saving} onClick={onContinue}>{t('beginner.continueOffline','Continue without account sync')}</Button></div>}
      <div className="flex flex-col sm:flex-row gap-2"><Button type="button" className="min-h-11 flex-1" disabled={loading||saving} onClick={()=>finish(selected)}>{t('common.continue','Continue')}</Button><Button type="button" variant="outline" className="min-h-11" disabled={loading||saving} onClick={()=>finish(new Set())}>{t('beginner.skip','Skip beginner guides')}</Button></div>
    </div>
  </div>;
}
