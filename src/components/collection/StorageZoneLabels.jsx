import React, { useId, useState } from 'react';
import { Button } from '@/components/ui/button';
import { useTranslation } from '@/components/i18n/safeTranslation';
import TobaccoLabelPreview from '@/components/tobacco/TobaccoLabelPreview';
import { createPrintableTobaccoLabelsHtml, printTobaccoLabels, downloadTobaccoLabels } from '@/lib/collection/tobaccoLabels';
import { buildStorageLabelChoices, selectedStorageLabels, buildStoragePrintLabels, MAX_STORAGE_LABELS } from '@/lib/collection/storageLabels';

function LabelSelection({ choices, selected, onChange }) {
  const { t } = useTranslation();
  const [visible, setVisible] = useState(30);
  const allSelected = selected.length === choices.length;
  const keys = new Set(selected.map(choice => choice.key));
  const full = selected.length >= MAX_STORAGE_LABELS;
  return (
    <fieldset className="min-w-0 space-y-2">
      <legend className="font-medium text-[#F5F1E7]">{t('storageLabels.choose')}</legend>
      <p className="text-xs text-[#D0C7B6]">{t('storageLabels.limit', { count: MAX_STORAGE_LABELS })}</p>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span aria-live="polite" className="text-sm text-[#D0C7B6]">{t('tobaccoLabels.selectedCount', { count: selected.length })}</span>
        <div className="flex flex-wrap gap-1">
          <Button type="button" size="sm" variant="outline" disabled={!selected.length} onClick={() => onChange([])}>{t('tobaccoLabels.clearSelection')}</Button>
          <Button type="button" size="sm" variant="outline" disabled={allSelected || choices.length > MAX_STORAGE_LABELS} onClick={() => onChange(choices.map(choice => choice.key))}>{t('tobaccoLabels.selectAll')}</Button>
        </div>
      </div>
      {choices.length ? <div className="max-h-56 overflow-y-auto rounded-lg border divide-y">
        {choices.slice(0, visible).map(choice => (
          <label key={choice.key} className="flex min-h-11 cursor-pointer items-center gap-3 p-2 text-sm text-[#F5F1E7]">
            <input type="checkbox" className="h-5 w-5 shrink-0 accent-primary" checked={keys.has(choice.key)} disabled={full && !keys.has(choice.key)}
              onChange={event => onChange(event.target.checked ? [...keys, choice.key] : [...keys].filter(key => key !== choice.key))} />
            <span className="min-w-0 break-words">{choice.title}{choice.subtitle && <span className="block text-xs text-[#D0C7B6]">{choice.subtitle}</span>}{choice.location && <span className="block text-xs text-[#D0C7B6]">{choice.location}</span>}</span>
          </label>
        ))}
      </div> : <p role="status" className="text-sm text-[#D0C7B6]">{t('storageLabels.noChoices')}</p>}
      {visible < choices.length && <Button type="button" size="sm" variant="outline" onClick={() => setVisible(n => n + 30)}>{t('storageZones.showMore')}</Button>}
    </fieldset>
  );
}

export default function StorageZoneLabels({ model, parentName = '' }) {
  const { t, locale, lang } = useTranslation();
  const options = buildStorageLabelChoices(model, { t, parentName });
  const [mode, setMode] = useState(() => options.locations.length ? 'locations' : 'items');
  const [selectedKeys, setSelectedKeys] = useState([]);
  const [includeLocation, setIncludeLocation] = useState(false);
  const [includeQuantity, setIncludeQuantity] = useState(false);
  const [error, setError] = useState('');
  const radioName = useId();
  const choices = options[mode];
  const selected = selectedStorageLabels(choices, selectedKeys);
  // A stale selection never prints a label for a removed or inaccessible row.
  const labels = buildStoragePrintLabels(selected, { includeLocation, includeQuantity: mode === 'items' && includeQuantity },
    { t, locale, unit: model.unit });
  const emit = (output, errorKey) => {
    if (!labels.length) return;
    setError('');
    try { output(createPrintableTobaccoLabelsHtml(labels, { title: t('tobaccoLabels.title'), lang })); }
    catch { setError(t(errorKey)); }
  };

  return (
    <div className="space-y-4 rounded-xl border bg-card p-3 text-card-foreground">
      <p className="text-sm text-[#D0C7B6]">{t('storageLabels.description')}</p>
      <fieldset className="flex flex-wrap gap-x-5 gap-y-2">
        <legend className="sr-only">{t('storageLabels.labelType')}</legend>
        {['locations', 'items'].map(value => <label key={value} className="flex min-h-11 items-center gap-2 text-sm text-[#F5F1E7]">
          <input type="radio" name={radioName} className="h-5 w-5 accent-primary" checked={mode === value} disabled={!options[value].length}
            onChange={() => { setMode(value); setSelectedKeys([]); setError(''); }} />
          {t('storageLabels.' + value)}
        </label>)}
      </fieldset>
      {mode === 'items' && <p className="text-xs text-[#D0C7B6]">{t('storageLabels.perRecord')}</p>}
      <LabelSelection key={mode} choices={choices} selected={selected} onChange={setSelectedKeys} />
      <fieldset className="space-y-1">
        <legend className="font-medium text-[#F5F1E7]">{t('tobaccoLabels.optionalFields')}</legend>
        <label className="flex min-h-11 items-center gap-2 text-sm text-[#F5F1E7]">
          <input type="checkbox" className="h-5 w-5 accent-primary" checked={includeLocation} onChange={event => setIncludeLocation(event.target.checked)} />{t('storageLabels.includeLocation')}
        </label>
        {mode === 'items' && <label className="flex min-h-11 items-center gap-2 text-sm text-[#F5F1E7]">
          <input type="checkbox" className="h-5 w-5 accent-primary" checked={includeQuantity} onChange={event => setIncludeQuantity(event.target.checked)} />{t('storageLabels.includeQuantity')}
        </label>}
      </fieldset>
      <TobaccoLabelPreview label={labels[0]} />
      {error && <p role="alert" className="text-sm text-[#F5F1E7]">{error}</p>}
      <div className="grid gap-2 sm:flex sm:flex-wrap">
        <Button type="button" disabled={!labels.length} onClick={() => emit(printTobaccoLabels, 'tobaccoLabels.printError')}>{t('tobaccoLabels.print')}</Button>
        <Button type="button" variant="outline" disabled={!labels.length} onClick={() => emit(downloadTobaccoLabels, 'tobaccoLabels.downloadError')}>{t('tobaccoLabels.download')}</Button>
      </div>
      <p className="text-xs text-[#D0C7B6]">{t('tobaccoLabels.printTip')}</p>
    </div>
  );
}
