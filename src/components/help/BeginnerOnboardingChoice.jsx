import React,{useState} from 'react';
import {BookOpen} from 'lucide-react';
import {BEGINNER_GUIDES,readBeginnerProgress,saveBeginnerProgress} from './beginnerGuides';
import {Button} from '@/components/ui/button';
import {useTranslation} from '@/components/i18n/safeTranslation';

export default function BeginnerOnboardingChoice({account,modules,onContinue}){
  const {t}=useTranslation();
  const [selected,setSelected]=useState(()=>new Set(modules.filter(m=>{try{return readBeginnerProgress(window.localStorage,account,m).selected;}catch{return false;}})));
  const finish=choices=>{for(const m of modules){try{const old=readBeginnerProgress(window.localStorage,account,m);saveBeginnerProgress(window.localStorage,account,m,{...old,selected:choices.has(m)});}catch{} }onContinue();};
  return <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 sm:p-5" role="dialog" aria-modal="true" aria-labelledby="beginner-onboarding-title">
    <div className="w-full max-w-xl max-h-[90dvh] overflow-y-auto rounded-2xl border border-[#b48c4b]/40 bg-[#211d19] text-[#f5f1e7] p-5 sm:p-6 space-y-4">
      <BookOpen className="w-7 h-7 text-[#e0c99b]"/><h2 id="beginner-onboarding-title" className="text-2xl font-bold">{t('beginner.onboardingTitle','New to collecting?')}</h2>
      <p className="text-sm text-[#e0d8c8]">{t('beginner.onboardingIntro','Choose the optional beginner guides you want to explore. They stay available in Help, with a restartable checklist. You can skip them or explore more than one.')}</p>
      {modules.map(m=>{const g=BEGINNER_GUIDES[m],checked=selected.has(m);return <div key={m} className="rounded-xl p-3 border border-[#b48c4b]/30">
        <label className="flex gap-3 items-start"><input type="checkbox" className="w-5 h-5 mt-1 accent-[#c6a15b]" checked={checked} onChange={e=>setSelected(prev=>{const next=new Set(prev);if(e.target.checked)next.add(m);else next.delete(m);return next;})}/><span><span className="font-semibold block">{t('beginner.'+m+'.title',g.title)}</span><span className="text-sm text-[#e0d8c8]">I’m new to {g.name}</span></span></label>
        {checked&&<div className="mt-3 text-sm space-y-2 text-[#e0d8c8]"><p>{g.summary}</p><ul className="list-disc pl-5">{g.tasks.map(t=><li key={t.id}>{t.title}</li>)}</ul><p>Open the full guide from the {g.name} dashboard or Help Center after setup.</p></div>}
      </div>;})}
      <div className="flex flex-col sm:flex-row gap-2"><Button type="button" className="min-h-11 flex-1" onClick={()=>finish(selected)}>{t('common.continue','Continue')}</Button><Button type="button" variant="outline" className="min-h-11" onClick={()=>finish(new Set())}>{t('beginner.skip','Skip beginner guides')}</Button></div>
    </div>
  </div>;
}
