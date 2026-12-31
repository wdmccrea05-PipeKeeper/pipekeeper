import React from 'react';
import { useTranslation } from '@/components/i18n/safeTranslation';

export default function TobaccoLabelPreview({ label }) {
  const { t } = useTranslation();
  if (!label) return <p role="status" className="text-sm text-muted-foreground">{t('tobaccoLabels.chooseLabel')}</p>;
  return (
    <div className="space-y-2">
      <h4 className="text-sm font-semibold text-foreground">{t('tobaccoLabels.preview')}</h4>
      {/* The preview intentionally uses black ink on white paper to match the printed sheet. */}
      <article className="max-w-sm break-words rounded-sm border border-neutral-600 bg-white p-3 text-neutral-950" dir="auto">
        <p className="font-bold">{label.title}</p>
        {label.subtitle && <p className="text-sm font-semibold">{label.subtitle}</p>}
        {label.fields.map(field => (
          <p key={field.label} className="mt-1 text-xs"><strong>{field.label}: </strong>{field.value}</p>
        ))}
      </article>
    </div>
  );
}
