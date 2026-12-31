import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { Button } from '@/components/ui/button';
import { useTranslation } from '@/components/i18n/safeTranslation';
import TobaccoLabelSelection from './TobaccoLabelSelection';
import TobaccoLabelOptions from './TobaccoLabelOptions';
import TobaccoLabelPreview from './TobaccoLabelPreview';
import {
  buildTobaccoLabels, createPrintableTobaccoLabelsHtml, downloadTobaccoLabels,
  labelChoices, printTobaccoLabels, readOwnedLabelContainers, selectedLabelChoices,
} from '@/lib/collection/tobaccoLabels';

const FIELD_KEYS = ['manufacturer', 'quantity', 'status', 'open', 'cellared', 'added',
  'batch', 'production', 'cellarStart', 'unnamedBlend'];

export default function TobaccoLabelSheet({ blend, email }) {
  const { t, lang, locale } = useTranslation();
  const [selected, setSelected] = useState(null);
  const [options, setOptions] = useState({ manufacturer: true, quantity: false, status: false, added: false, blendDetails: false });
  const [error, setError] = useState('');
  const query = useQuery({
    queryKey: ['tobacco-label-containers', email, blend.id],
    queryFn: () => readOwnedLabelContainers(base44.entities.TobaccoContainer, { email, blendId: blend.id }),
    refetchOnMount: 'always',
    retry: false,
  });
  if (query.isPending || query.isFetching) return <p role="status">{t('common.loading')}</p>;
  if (query.isError || !Array.isArray(query.data)) return (
    <div className="space-y-3"><p role="alert">{t('tobaccoLabels.loadError')}</p><Button type="button" onClick={() => query.refetch()}>{t('common.retry')}</Button></div>
  );
  const choices = labelChoices(query.data, t('tobaccoLabels.generic'));
  const labels = buildTobaccoLabels(blend, selectedLabelChoices(choices, selected), options, {
    locale, labels: Object.fromEntries(FIELD_KEYS.map(key => [key, t('tobaccoLabels.' + key)])),
  });
  const emit = (output, errorKey) => {
    if (!labels.length) return;
    setError('');
    try { output(createPrintableTobaccoLabelsHtml(labels, { title: t('tobaccoLabels.title'), lang })); }
    catch { setError(t(errorKey)); }
  };
  return (
    <div className="space-y-5">
      {!query.data.length && <p className="text-sm text-muted-foreground">{t('tobaccoLabels.noContainers')}</p>}
      <TobaccoLabelSelection choices={choices} selectedKeys={selected} onChange={setSelected} />
      <TobaccoLabelOptions options={options} hasContainers={query.data.length > 0} onChange={setOptions} />
      <TobaccoLabelPreview label={labels[0]} />
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <div className="grid gap-2 sm:flex sm:flex-wrap">
        <Button type="button" disabled={!labels.length} onClick={() => emit(printTobaccoLabels, 'tobaccoLabels.printError')}>{t('tobaccoLabels.print')}</Button>
        <Button type="button" variant="outline" disabled={!labels.length} onClick={() => emit(downloadTobaccoLabels, 'tobaccoLabels.downloadError')}>{t('tobaccoLabels.download')}</Button>
      </div>
      <p className="text-xs text-muted-foreground">{t('tobaccoLabels.printTip')}</p>
    </div>
  );
}
