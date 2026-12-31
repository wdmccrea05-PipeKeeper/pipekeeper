import React, { useEffect, useId, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useTranslation } from '@/components/i18n/safeTranslation';
import { elapsedSeconds } from '@/lib/sessionHistory/sessionDetails';

export default function SessionDurationField({ form, onChange, disabled = false }) {
  const { t } = useTranslation();
  const id = useId();
  const [now, setNow] = useState(Date.now);
  const [showTips, setShowTips] = useState(() => {
    try { return localStorage.getItem('ck-journal-guide') === '1'; } catch { return false; }
  });
  const toggleTips = (enabled) => {
    setShowTips(enabled);
    try { localStorage.setItem('ck-journal-guide', enabled ? '1' : '0'); } catch { /* private browsing */ }
  };
  const timer = form._timer;
  const running = timer?.startedAt != null;
  useEffect(() => {
    if (!running) return;
    const tick = () => setNow(Date.now());
    tick();
    const interval = setInterval(tick, 500);
    return () => clearInterval(interval);
  }, [running]);
  const seconds = elapsedSeconds(timer, now);
  const stop = () => onChange({ _timer: { seconds: elapsedSeconds(timer), startedAt: null } });
  return <div className="space-y-2 rounded-xl border border-[#78664b] p-3 bg-[#302b25] text-[#f5f1e7]">
    <label htmlFor={id} className="block text-sm font-medium">{t('sessionRecorder.duration', 'Session duration (optional)')}</label>
    <div className="flex flex-wrap items-center gap-2">
      <Input id={id} className="max-w-[9rem] text-[#f5f1e7] bg-[#211d19]" type="number" min="0" max="1440" step="0.01" value={timer ? (seconds / 60).toFixed(2) : form.duration_minutes ?? ''} onChange={e => onChange({ duration_minutes: e.target.value, _timer: null })} disabled={disabled || running} placeholder={t('sessionRecorder.minutes', 'Minutes')} />
      <span className="tabular-nums text-lg font-semibold" aria-label={t('sessionRecorder.elapsed', 'Elapsed time')}>{timer ? [Math.floor(seconds/3600),Math.floor(seconds/60)%60,seconds%60].map(n => String(n).padStart(2,'0')).join(':') : ''}</span>
    </div>
    <div className="flex flex-wrap gap-2">
      <Button type="button" variant="outline" disabled={disabled} onClick={() => { if (running) stop(); else { const timestamp=Date.now(); setNow(timestamp); onChange({_timer:{seconds:timer?.seconds ?? 0,startedAt:timestamp}}); } }}>
        {running ? t('sessionRecorder.pause','Pause') : timer ? t('sessionRecorder.resume','Resume') : t('sessionRecorder.start','Start timer')}
      </Button>
      {timer && <Button type="button" variant="outline" disabled={disabled} onClick={() => onChange({_timer:null,duration_minutes:''})}>{t('sessionRecorder.reset','Reset')}</Button>}
    </div>
    <p className="text-xs text-[#e0d8c8]">{t('sessionRecorder.help','Record elapsed time or enter minutes manually. The timer does not send reminders. Saving records the elapsed time.')}</p>
    <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={showTips} onChange={e=>toggleTips(e.target.checked)} />{t('sessionRecorder.showTips','Show journal tips')}</label>
    {showTips && <ul className="list-disc pl-5 text-sm text-[#e0d8c8] space-y-1">
      <li>{t('sessionRecorder.tip1','For a reliable record, enter the actual elapsed time; leave it blank if unknown.')}</li>
      <li>{t('sessionRecorder.tip2','Use the same catalog item and bowl record when comparing your historical entries.')}</li>
      <li>{t('sessionRecorder.tip3','Record condition and personal observations separately from estimated characteristics. A short or long session is not a performance score.')}</li>
    </ul>}
  </div>;
}
