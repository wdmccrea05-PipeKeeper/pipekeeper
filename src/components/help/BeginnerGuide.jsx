import React from 'react';
import {Link} from 'react-router-dom';
import {BookOpen,ArrowRight,CheckCircle2,RotateCcw} from 'lucide-react';
import {BEGINNER_GUIDES,beginnerRoute} from './beginnerGuides';
import {useTranslation} from '@/components/i18n/safeTranslation';

import {useBeginnerProgress} from './useBeginnerProgress';
export function BeginnerGuideLink({module,compact=false}){
  const {t}=useTranslation(),g=BEGINNER_GUIDES[module];
  if(!g)return null;
  return <Link to={beginnerRoute(module)} className={compact?'inline-flex items-center gap-2 text-sm font-semibold underline underline-offset-4':'flex gap-3 items-center justify-between rounded-xl border border-[#b48c4b]/40 p-3 hover:bg-[#b48c4b]/10 text-[var(--ck-paper-action)]'}>
    <BookOpen className="w-5 h-5 shrink-0"/><span className="min-w-0 flex-1">{t('beginner.'+module+'.title',g.title)}{!compact&&<span className="block text-xs font-normal mt-1">{t('beginner.reference','Beginner guide and setup checklist')}</span>}</span>{!compact&&<ArrowRight className="w-4 h-4 shrink-0"/>}
  </Link>;
}

export default function BeginnerGuide({module,account}){
  const {t,lang}=useTranslation(), g=BEGINNER_GUIDES[module];
  const {progress,status,busy,change}=useBeginnerProgress(account,module);
  if(!g)return null;
  const checked=new Set(progress.completed);
  return <article className="rounded-2xl border border-[#b48c4b]/35 bg-[#292c2e] p-4 sm:p-6 space-y-5 text-[#f5f1e7] min-w-0" aria-label={t('beginner.'+module+'.title',g.title)}>
    <div><h2 className="font-bold text-2xl break-words">{t('beginner.'+module+'.title',g.title)}</h2>{lang&&lang!=='en'&&<p className="text-xs text-amber-200 mt-2">{t('beginner.englishNotice','Detailed educational text is currently available in English.')}</p>}<p lang="en" className="text-sm text-[#d8cbb6] mt-2">{g.summary}</p></div>
    <div className="space-y-3"><div className="flex items-start gap-3 flex-wrap justify-between"><div><h3 className="text-lg font-semibold">{t('beginner.checklist','Setup checklist')}</h3><p className="text-sm text-[#d8cbb6]">{checked.size} / {g.tasks.length} {t('beginner.completed','completed')} · {status==='loading'||busy?t('beginner.syncing','Checking account progress…'):status==='synced'?t('beginner.synced','Saved to your account.'):status==='guest'?t('beginner.guest','Sign in to save progress.'):t('beginner.local','Saved on this device only.')}</p></div>
    {!!account&&<button type="button" className="inline-flex items-center gap-2 border border-[#b48c4b]/40 rounded-lg min-h-11 px-3 text-sm" disabled={busy||status==='loading'} onClick={()=>change({kind:'restart'})}><RotateCcw className="w-4 h-4"/>{t('beginner.reset','Restart checklist')}</button>}</div>
    <div className="h-2 bg-[#16191a] rounded-full overflow-hidden" role="progressbar" aria-label={t('beginner.progressLabel','Checklist progress')} aria-valuenow={checked.size} aria-valuemin={0} aria-valuemax={g.tasks.length}><div className="h-full bg-[#c6a15b]" style={{width:checked.size/g.tasks.length*100+'%'}}/></div>
    <ul className="space-y-2">{g.tasks.map(task=><li key={task.id} className="rounded-lg border border-[#b48c4b]/20 p-3">
      <div className="flex gap-3 items-start"><label className="flex gap-3 items-start flex-1 min-w-0"><input type="checkbox" className="mt-1 w-5 h-5 shrink-0 accent-[#c6a15b]" disabled={!account||busy||status==='loading'} checked={checked.has(task.id)} onChange={e=>change({kind:'task',id:task.id,value:e.target.checked})}/><span className="min-w-0"><span className="font-semibold block">{task.title}</span><span className="text-sm text-[#d8cbb6] block mt-1">{task.description}</span></span></label></div>
      <Link to={task.route} className="inline-flex items-center gap-1 ml-8 text-sm text-[#edcb8f] underline underline-offset-2 mt-2 min-h-9">{task.linkLabel}<ArrowRight className="w-3.5 h-3.5"/></Link>
    </li>)}</ul>
    {['local','unsaved'].includes(status)&&<div role="status" className="text-sm text-amber-200"><p>{status==='local'?t('beginner.syncDeferred','Account sync is unavailable. Local changes will be retried when you reopen the guide.'):t('beginner.syncFailed','Checklist changes could not be saved. Retry when you reconnect.')}</p><button type="button" className="underline min-h-11" disabled={busy} onClick={()=>change()}>{t('beginner.retrySync','Retry sync')}</button></div>}
    <p className="text-xs text-[#d8cbb6]">{t('beginner.completionNote','Mark steps complete when you understand or have explored the tool. No new purchase, smoking or drinking is needed to complete this checklist.')}</p>
    </div>
    <div className="space-y-3"><h3 className="text-lg font-semibold">{t('beginner.referenceTitle','Beginner reference')}</h3>{g.topics.map((item,i)=><details key={item.title} className="rounded-lg border border-[#b48c4b]/25 p-3" open={i===0?true:undefined}><summary className="cursor-pointer font-semibold text-[#f5f1e7]">{item.title}</summary><p className="mt-2 text-sm leading-relaxed text-[#e0d8c8] break-words">{item.text}</p></details>)}</div>
    <div className="space-y-2"><h3 className="font-semibold">{t('beginner.sources','Reference sources')}</h3><ul className="space-y-1 text-sm">{g.sources.map(s=><li key={s.url}><a className="text-[#edcb8f] underline break-words" href={s.url} target="_blank" rel="noreferrer">{s.label}</a></li>)}</ul></div>
    <Link to={g.home} className="inline-flex gap-2 items-center text-[#edcb8f] underline"><CheckCircle2 className="w-4 h-4"/>{t('beginner.returnTo','Return to')} {g.name}</Link>
  </article>;
}
