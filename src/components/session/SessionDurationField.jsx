import React, { useEffect, useId, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { useTranslation } from '@/components/i18n/safeTranslation';
import { elapsedSeconds } from '@/lib/sessionHistory/sessionDetails';
import { readTimerDraft, writeTimerDraft, clearTimerDraft, newTimer } from '@/lib/sessionHistory/timerDraft';
import { Clock, Pause, Play, RotateCcw, Check } from 'lucide-react';

export default function SessionDurationField({ form, onChange, disabled = false, draftKey = null }) {
  const { t } = useTranslation();
  const id = useId();
  const [now, setNow] = useState(Date.now);
  const [expanded, setExpanded] = useState(false);
  const [recovered, setRecovered] = useState(null);
  const [showTips, setShowTips] = useState(() => {
    try { return localStorage.getItem('ck-journal-guide') === '1'; } catch { return false; }
  });
  const toggleTips = (enabled) => {
    setShowTips(enabled);
    try { localStorage.setItem('ck-journal-guide', enabled ? '1' : '0'); } catch { /* private browsing */ }
  };
  const timer = form._timer;
  const running = timer?.startedAt != null;
  useEffect(() => { setRecovered(readTimerDraft(draftKey)); },[draftKey]);
  useEffect(() => {
    if (!running) return;
    const tick = () => setNow(Date.now());
    tick();
    const interval = setInterval(tick, 250);
    return () => clearInterval(interval);
  }, [running]);
  const seconds = elapsedSeconds(timer, now);
  const displayTime = [Math.floor(seconds/3600),Math.floor(seconds/60)%60,seconds%60].map(n => String(n).padStart(2,'0')).join(':');
  const changeTimer = next => {
    setNow(Date.now());
    onChange({_timer:next});
    writeTimerDraft(draftKey,next);
    setRecovered(null);
  };
  const pause = () => changeTimer({...timer,seconds:elapsedSeconds(timer),startedAt:null});
  const resume = () => changeTimer({...timer,startedAt:Date.now()});
  const reset = () => {
    clearTimerDraft(draftKey,timer?.id);
    onChange({_timer:null,duration_minutes:''});
    setRecovered(null);
  };
  const openTimer = () => {
    if (!timer) changeTimer(newTimer());
    setExpanded(true);
  };
  const showRecovery = !timer && recovered && !form.duration_minutes;
  return <div className="space-y-2 rounded-xl border border-[#78664b] p-3 bg-[#302b25] text-[#f5f1e7]">
    <label htmlFor={id} className="block text-sm font-medium">{t('sessionRecorder.duration', 'Session duration (optional)')}</label>
    <div className="flex flex-wrap items-center gap-2">
      <Input id={id} className="max-w-[8rem] text-[#f5f1e7] bg-[#211d19]" type="number" min="0" max="1440" step="0.01" value={timer ? (seconds / 60).toFixed(2) : form.duration_minutes ?? ''} onChange={e => {clearTimerDraft(draftKey,timer?.id);onChange({ duration_minutes: e.target.value, _timer: null });}} disabled={disabled || running} placeholder={t('sessionRecorder.minutes', 'Minutes')} />
      <Button type="button" className="h-11 min-w-32 bg-[#a98040] hover:bg-[#ba9254] text-[#211d19]" disabled={disabled || showRecovery} onClick={openTimer}>
        <Clock className="w-4 h-4 mr-2"/>{timer ? t('sessionRecorder.openTimer','Open stopwatch') : t('sessionRecorder.start','Start timer')}
      </Button>
      {timer && <span className="font-mono tabular-nums font-semibold text-sm">{displayTime}</span>}
    </div>
    {showRecovery && <div className="rounded-lg bg-[#42392e] p-3 space-y-2 text-sm">
      <p>{t('sessionRecorder.recover','An unsaved stopwatch was found on this device. Restore it only if it belongs to this entry.')}</p>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" onClick={()=>{changeTimer({...recovered,seconds:elapsedSeconds(recovered),startedAt:null});setExpanded(true);}} disabled={disabled}>{t('sessionRecorder.restore','Restore stopwatch')}</Button>
        <Button type="button" variant="outline" onClick={()=>{clearTimerDraft(draftKey,recovered.id);setRecovered(null);}} disabled={disabled}>{t('common.discard','Discard')}</Button>
      </div>
    </div>}
    <Dialog open={expanded} onOpenChange={setExpanded}>
      <DialogContent className="w-[calc(100%_-_1rem)] max-w-lg max-h-[90dvh] overflow-y-auto rounded-2xl bg-[#211d19] border-[#78664b] text-[#f5f1e7] p-5 sm:p-8">
        <DialogHeader>
          <DialogTitle className="text-xl text-[#f5f1e7]">{t('sessionRecorder.stopwatch','Session stopwatch')}</DialogTitle>
          <DialogDescription className="text-[#e0d8c8]">{t('sessionRecorder.stopwatchHelp','Record elapsed time. You can minimize this window or return the recorded time to your journal.')}</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col items-center justify-center min-h-36 rounded-xl bg-[#302b25] px-2 py-7">
          <span className="font-mono tabular-nums text-[clamp(2.25rem,11vw,4.5rem)] leading-none tracking-tight font-bold" aria-label={t('sessionRecorder.elapsed','Elapsed time')}>{displayTime}</span>
          <span className="mt-3 text-sm text-[#e0d8c8]">{running ? t('sessionRecorder.running','Recording elapsed time') : t('sessionRecorder.paused','Paused')}</span>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Button type="button" className="h-14 text-base bg-[#a98040] hover:bg-[#ba9254] text-[#211d19]" disabled={disabled} onClick={running ? pause : timer ? resume : ()=>changeTimer(newTimer())}>
            {running ? <Pause className="mr-2 w-5 h-5"/> : <Play className="mr-2 w-5 h-5"/>}{running ? t('sessionRecorder.pause','Pause') : timer ? t('sessionRecorder.resume','Resume') : t('sessionRecorder.start','Start timer')}
          </Button>
          <Button type="button" className="h-14 text-base" variant="outline" disabled={!timer || disabled} onClick={reset}><RotateCcw className="mr-2 w-5 h-5"/>{t('sessionRecorder.reset','Reset')}</Button>
          <Button type="button" variant="outline" className="h-12" onClick={()=>setExpanded(false)}>{t('sessionRecorder.minimize','Minimize')}</Button>
          <Button type="button" className="h-12 bg-[#a98040] hover:bg-[#ba9254] text-[#211d19]" disabled={disabled} onClick={()=>{if(running)pause();setExpanded(false);}}><Check className="mr-2 w-5 h-5"/>{t('common.done','Done')}</Button>
        </div>
      </DialogContent>
    </Dialog>
    <p className="text-xs text-[#e0d8c8]">{t('sessionRecorder.help','Record elapsed time or enter minutes manually. The timer does not send reminders. Saving records the elapsed time.')}</p>
    <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={showTips} onChange={e=>toggleTips(e.target.checked)} />{t('sessionRecorder.showTips','Show journal tips')}</label>
    {showTips && <ul className="list-disc pl-5 text-sm text-[#e0d8c8] space-y-1">
      <li>{t('sessionRecorder.tip1','For a reliable record, enter the actual elapsed time; leave it blank if unknown.')}</li>
      <li>{t('sessionRecorder.tip2','Use the same catalog item and bowl record when comparing your historical entries.')}</li>
      <li>{t('sessionRecorder.tip3','Record condition and personal observations separately from estimated characteristics. A short or long session is not a performance score.')}</li>
    </ul>}
  </div>;
}
