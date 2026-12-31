import React from 'react';
import { useTranslation } from '@/components/i18n/safeTranslation';

const OPTIONS = [
  ['manufacturer', 'tobaccoLabels.manufacturer'],
  ['quantity', 'tobaccoLabels.quantity'],
  ['status', 'tobaccoLabels.status'],
  ['added', 'tobaccoLabels.added'],
  ['blendDetails', 'tobaccoLabels.blendDetails'],
];

export default function TobaccoLabelOptions({ options, hasContainers, onChange }) {
  const { t } = useTranslation();
  return (
    <fieldset className="space-y-1">
      <legend className="font-semibold text-[#F5F1E7]">{t('tobaccoLabels.optionalFields')}</legend>
      <p className="text-xs text-[#D0C7B6]">{t('tobaccoLabels.savedFieldsOnly')}</p>
      <div className="grid gap-x-4 sm:grid-cols-2">
        {OPTIONS.filter(([key]) => hasContainers || key === 'manufacturer' || key === 'blendDetails').map(([key, translationKey]) => (
          <label key={key} className="flex min-h-11 cursor-pointer items-center gap-3 text-sm text-[#F5F1E7]">
            <input type="checkbox" className="h-5 w-5 shrink-0 accent-[#C9A96B]" checked={options[key]}
              onChange={event => onChange({ ...options, [key]: event.target.checked })} />
            <span>{t(translationKey)}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
