import React, {useId} from 'react';
import {Input} from '@/components/ui/input';
import {useTranslation} from '@/components/i18n/safeTranslation';

export default function PipeProductionIntake({draft,onChange,disabled=false}){
  const {t}=useTranslation();
  const id=useId();
  const change=(patch)=>onChange({...draft,...patch});
  return <fieldset className="space-y-2 text-[#f5f1e7]" disabled={disabled}>
    <label className="block text-sm font-medium" htmlFor={id}>{t('fields.productionClassification','Production classification')}</label>
    <select id={id} className="block w-full rounded-md border border-[#b48c4b]/40 bg-[#20170f] px-3 py-2 min-h-11 text-[#f5f1e7]" value={draft.classification} onChange={e=>change({classification:e.target.value,number:'',size:''})}>
      <option value="">{t('common.unknown','Unknown')}</option>
      <option value="standard">{t('fields.standardProduction','Standard production')}</option>
      <option value="limited">{t('fields.limitedEdition','Limited edition / numbered production')}</option>
      <option value="unique">{t('fields.uniqueProduction','One-of-a-kind / unique commission')}</option>
    </select>
    {draft.classification==='unique'&&<p className="text-sm">1 of 1</p>}
    {draft.classification==='limited'&&<div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
      <div><label className="block text-xs mb-1" htmlFor={id+'-number'}>{t('fields.editionNumber','Individual edition number')}</label><Input id={id+'-number'} type="number" min="1" step="1" value={draft.number} onChange={e=>change({number:e.target.value})}/></div>
      <div><label className="block text-xs mb-1" htmlFor={id+'-size'}>{t('fields.editionSize','Total edition size')}</label><Input id={id+'-size'} type="number" min="2" step="1" value={draft.size} onChange={e=>change({size:e.target.value})}/></div>
    </div>}
  </fieldset>;
}
