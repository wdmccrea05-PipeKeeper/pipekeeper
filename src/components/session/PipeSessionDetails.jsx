import React from 'react';
import SessionDurationField from './SessionDurationField';
import { Input } from '@/components/ui/input';
import { useTranslation } from '@/components/i18n/safeTranslation';
export default function PipeSessionDetails({ form, onChange, disabled, draftKey }) {
  const { t } = useTranslation();
  const fields = [
    ['session_rating','Session rating (1–5)','number',1,5,1],
    ['recorded_quantity_grams','Recorded quantity (g; used if inventory adjustment is enabled)','number',0,1000,0.01],
    ['condition_observation','Condition observation','text'],
    ['residual_aroma_observation','Residual aroma observation','text'],
    ['session_location','Location (optional)','text'],
  ];
  return <div className="space-y-3">
    <SessionDurationField form={form} onChange={onChange} disabled={disabled} draftKey={draftKey}/>
    <details className="rounded-xl border border-[#78664b] p-3 text-[#f5f1e7]">
      <summary className="cursor-pointer font-medium">{t('sessionRecorder.additional','Additional journal details (optional)')}</summary>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">{fields.map(([key,label,type,min,max,step]) => <label key={key} className="block text-sm space-y-1"><span>{t('sessionRecorder.'+key,label)}</span><Input className="text-[#f5f1e7] bg-[#211d19]" type={type} min={min} max={max} step={step} maxLength={500} value={form[key] ?? ''} disabled={disabled} onChange={e=>onChange({[key]:e.target.value})}/></label>)}</div>
    </details>
  </div>;
}
