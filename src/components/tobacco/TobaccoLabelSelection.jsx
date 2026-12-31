import React from 'react';
import { Button } from '@/components/ui/button';
import { useTranslation } from '@/components/i18n/safeTranslation';
import { selectedLabelChoices } from '@/lib/collection/tobaccoLabels';

export default function TobaccoLabelSelection({ choices, selectedKeys, onChange }) {
  const { t } = useTranslation();
  const selected = selectedLabelChoices(choices, selectedKeys);
  const allSelected = selected.length === choices.length;
  const keys = selected.map(choice => choice.key);

  return (
    <fieldset className="min-w-0 space-y-2">
      <legend className="font-semibold text-[#F5F1E7]">{t('tobaccoLabels.selectContainers')}</legend>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm text-[#D0C7B6]" aria-live="polite">{t('tobaccoLabels.selectedCount', { count: selected.length })}</span>
        <Button type="button" size="sm" variant="outline" onClick={() => onChange(allSelected ? [] : null)}>
          {t(allSelected ? 'tobaccoLabels.clearSelection' : 'tobaccoLabels.selectAll')}
        </Button>
      </div>
      <div className="max-h-40 overflow-y-auto rounded-lg border border-[#887453] divide-y divide-[#66583F]">
        {choices.map(choice => (
          <label key={choice.key} className="flex min-h-11 cursor-pointer items-center gap-3 p-3 text-sm text-[#F5F1E7]">
            <input type="checkbox" className="h-5 w-5 shrink-0 accent-[#C9A96B]" checked={keys.includes(choice.key)}
              onChange={event => onChange(event.target.checked ? [...keys, choice.key] : keys.filter(key => key !== choice.key))} />
            <span className="min-w-0 break-words">{choice.name}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
