import React, { useEffect, useMemo, useRef, useState } from 'react';
import { FileCheck2 } from 'lucide-react';
import { base44 } from '@/api/base44Client';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { useTranslation } from '@/components/i18n/safeTranslation';
import { lookupCommercialReferenceName } from '@/components/identify/referenceLookup';
import {
  approvedCorrectionRows, canReviewOwnedRecord, compareReference, initialReferenceQuery,
  referenceReviewKey, referenceValue, verifyReferenceReviewFresh,
} from '@/lib/collection/referenceComparison';

const FIELD_LABELS = {
  production_count: 'Documented edition size', release_year: 'Release year', shape_number: 'Shape number', line_or_series: 'Line / series', bowl_style: 'Bowl style',
  shank_shape: 'Shank shape', size_class: 'Size class', bowl_material: 'Bowl material',
  stem_material: 'Stem material', country_of_origin: 'Country of origin',
  length_mm: 'Overall length', weight_grams: 'Weight', bowl_height_mm: 'Outer bowl height',
  bowl_width_mm: 'Outer bowl width', bowl_diameter_mm: 'Chamber diameter', bowl_depth_mm: 'Chamber depth',
  tobacco_components: 'Components', blend_type: 'Blend type', production_status: 'Production status',
  packaging_size: 'Package size', bottle_size: 'Bottle size', abv: 'ABV',
  release_type: 'Release type', length_inches: 'Length', ring_gauge: 'Ring gauge',
};
const fieldLabel = key => FIELD_LABELS[key] || key.charAt(0).toUpperCase() + key.slice(1).replaceAll('_', ' ');

function Row({ row, selected, toggle, t, confirmed }) {
  return (
    <div className="rounded-lg border border-[#b48c4b]/30 p-3 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-semibold text-sm">{fieldLabel(row.key)}</span>
        <span className="text-xs font-medium text-[#edcb8f]">{t('catalogComparison.' + row.status)}</span>
      </div>
      <div className="grid grid-cols-2 gap-3 text-sm break-words">
        <div><p className="text-xs text-[#d8cbb6]">{t('catalogComparison.current')}</p>
          <p>{referenceValue(row.current, row.unit) || t('catalogComparison.unknown')}</p></div>
        <div><p className="text-xs text-[#d8cbb6]">{t('catalogComparison.documented')}</p>
          <p>{referenceValue(row.documented, row.unit) || t('catalogComparison.unknown')}</p></div>
      </div>
      {row.policy === 'measurement' && <p className="text-xs text-[#d8cbb6]">{t('catalogComparison.modelMeasurement')}</p>}
      {row.unsupported && <p className="text-xs text-[#edcb8f]">{t('catalogComparison.unsupported')}</p>}
      {row.mapped && <p className="text-xs text-[#d8cbb6]">{t('catalogComparison.mapped', { value: referenceValue(row.proposed, row.unit) })}</p>}
      {row.eligible && (
        <label className="flex gap-2 items-center min-h-10 text-sm">
          <input type="checkbox" checked={selected} disabled={!confirmed} onChange={() => toggle(row.key)}
            className="accent-[#c69a54] h-4 w-4 shrink-0" aria-label={t('catalogComparison.selectField', { field: fieldLabel(row.key) })} />
          {t('catalogComparison.selectField', { field: fieldLabel(row.key) })}
        </label>
      )}
    </div>
  );
}

export default function ReferenceComparisonButton({ itemType, record, email, userId, onEdit }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState(() => initialReferenceQuery(itemType, record));
  const [matches, setMatches] = useState([]);
  const [chosenId, setChosenId] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [selected, setSelected] = useState([]);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const request = useRef(0);
  const reviewKey = referenceReviewKey(itemType, record);

  const reset = () => {
    request.current += 1;
    setBusy(false); setMatches([]); setChosenId(''); setConfirmed(false); setSelected([]); setNotice('');
    setQuery(initialReferenceQuery(itemType, record));
  };
  useEffect(() => {
    reset();
    setOpen(false);
    return () => { request.current += 1; };
  }, [reviewKey, email, userId, itemType]); // eslint-disable-line react-hooks/exhaustive-deps

  const chosen = matches.find(match => match.reference.id === chosenId);
  const comparison = useMemo(() => compareReference(itemType, record, chosen, matches),
    [itemType, record, chosen, matches]);
  const approved = approvedCorrectionRows(comparison, selected, confirmed);
  const eligibleIdentity = ['exact', 'confirmVariant'].includes(comparison.identity);
  const summary = approved.length ? [
    chosen.raw.name,
    ...approved.map(row => fieldLabel(row.key) + ': ' + referenceValue(row.proposed, row.unit)),
    chosen.reference.sourceName + ' (' + chosen.reference.verifiedAt.slice(0, 10) + ')',
    chosen.reference.sourceUrl,
  ].join('\n') : '';

  const changeOpen = next => {
    reset();
    setOpen(next);
  };
  const choose = id => {
    setChosenId(id); setSelected([]); setConfirmed(false); setNotice('');
  };
  const toggle = key => setSelected(previous => previous.includes(key)
    ? previous.filter(value => value !== key) : [...previous, key]);

  const search = async () => {
    if (busy || query.trim().length < 3) return;
    const token = ++request.current;
    setBusy(true); setMatches([]); choose('');
    try {
      if (!await verifyReferenceReviewFresh(base44, { kind: itemType, record, email, userId })) {
        if (token === request.current) setNotice('stale');
        return;
      }
      const result = await lookupCommercialReferenceName(query, itemType);
      if (token !== request.current) return;
      setMatches(Array.isArray(result) ? result : []);
      if (!result?.length) setNotice('noMatches');
    } catch {
      if (token === request.current) setNotice('noMatches');
    } finally {
      if (token === request.current) setBusy(false);
    }
  };

  const handoff = async (edit = false) => {
    if (busy || !approved.length) return;
    const token = ++request.current;
    setBusy(true); setNotice('');
    try {
      if (!await verifyReferenceReviewFresh(base44, { kind: itemType, record, email, userId })) {
        if (token === request.current) {
          setNotice('stale'); setConfirmed(false); setSelected([]);
        }
        return;
      }
      if (token !== request.current) return;
      if (edit) {
        changeOpen(false);
        onEdit?.();
      } else {
        if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable');
        await navigator.clipboard.writeText(summary);
        if (token === request.current) setNotice('copied');
      }
    } catch {
      if (token === request.current) setNotice(edit ? 'stale' : 'copyError');
    } finally {
      if (token === request.current) setBusy(false);
    }
  };
  if (!canReviewOwnedRecord(record, email, userId)) return null;
  const visibleRows = comparison.rows.filter(row => row.status !== 'unknownReference' || referenceValue(row.current, row.unit) != null);
  const unknownRows = comparison.rows.filter(row => !visibleRows.includes(row));

  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogTrigger asChild><Button variant="outline" size="sm" className="gap-2 min-h-10">
        <FileCheck2 className="w-4 h-4 shrink-0" />{t('catalogComparison.title')}
      </Button></DialogTrigger>
      <DialogContent className="w-[calc(100%_-_1.5rem)] max-w-2xl max-h-[85dvh] overflow-y-auto bg-[#292c2e] text-[#f5f1e7] p-4 sm:p-6">
        <DialogHeader><DialogTitle>{t('catalogComparison.title')}</DialogTitle>
          <DialogDescription className="text-[#d8cbb6]">{t('catalogComparison.description')}</DialogDescription></DialogHeader>
        <form className="space-y-2" onSubmit={event => { event.preventDefault(); search(); }}>
          <label htmlFor="verified-reference-query" className="text-sm font-medium">{t('catalogComparison.query')}</label>
          <div className="flex flex-col sm:flex-row gap-2">
            <Input id="verified-reference-query" value={query} maxLength={160} disabled={busy}
              onChange={event => { setQuery(event.target.value); setMatches([]); choose(''); }} />
            <Button type="submit" disabled={busy || query.trim().length < 3}>{t('catalogComparison.search')}</Button>
          </div>
          <p className="text-xs text-[#d8cbb6]">{t('catalogComparison.publicQuery')}</p>
        </form>
        {busy && <p role="status" className="text-sm text-[#edcb8f]">{t('common.loading')}</p>}
        {notice && <p role="status" className="text-sm rounded-lg border border-[#b48c4b]/40 p-3 text-[#f5f1e7]">{t('catalogComparison.' + notice)}</p>}
        {matches.length > 0 && (
          <fieldset disabled={busy} className="space-y-2">
            <legend className="text-sm font-bold">{t('catalogComparison.choose')}</legend>
            {matches.map(match => (
              <label key={match.reference.id} className="flex gap-3 items-start border border-[#b48c4b]/30 rounded-lg p-3 cursor-pointer text-sm break-words">
                <input type="radio" name="verified-reference" checked={chosenId === match.reference.id}
                  onChange={() => choose(match.reference.id)} className="mt-1 accent-[#c69a54] shrink-0" />
                <span className="min-w-0">
                  <span className="block font-semibold">{match.raw.maker || match.raw.manufacturer || match.raw.distillery || match.raw.brand || match.raw.producer} · {match.raw.name}</span>
                  <span className="block text-[#d8cbb6]">{match.reference.variant}</span>
                </span>
              </label>
            ))}
          </fieldset>
        )}
        {chosen && (
          <div className="space-y-3">
            <div className="border border-[#b48c4b]/30 rounded-lg p-3 text-sm space-y-1 break-words">
              <p className="font-semibold">{chosen.reference.sourceName} · {chosen.reference.verifiedAt.slice(0, 10)}</p>
              <a href={chosen.reference.sourceUrl} target="_blank" rel="noopener noreferrer" className="text-[#edcb8f] underline break-all">{t('catalogComparison.source')}</a>
              <p>{t('catalogComparison.' + comparison.identity)}</p>
            </div>
            {eligibleIdentity && (
              <label className="flex gap-3 min-h-10 items-center text-sm">
                <input type="checkbox" checked={confirmed} disabled={busy} className="accent-[#c69a54] h-4 w-4 shrink-0"
                  onChange={event => { setConfirmed(event.target.checked); setSelected([]); setNotice(''); }} />
                {t('catalogComparison.confirm')}
              </label>
            )}
            {visibleRows.map(row => <Row key={row.key} row={row} selected={selected.includes(row.key)}
              toggle={toggle} t={t} confirmed={confirmed && !busy} />)}
            {unknownRows.length > 0 && <details className="space-y-2 text-sm">
              <summary className="cursor-pointer text-[#d8cbb6]">{t('catalogComparison.unknownFields')}</summary>
              {unknownRows.map(row => <Row key={row.key} row={row} selected={false}
                toggle={toggle} t={t} confirmed={false} />)}
            </details>}
            {approved.length > 0 && (
              <div className="space-y-2 border-t border-[#b48c4b]/30 pt-3">
                <p className="text-sm font-semibold">{t('catalogComparison.selected')}</p>
                <p className="text-sm text-[#d8cbb6]">{t('catalogComparison.manualEdit')}</p>
                <textarea className="w-full rounded-lg bg-[#1d2021] p-3 text-sm border border-[#b48c4b]/35" readOnly
                  aria-label={t('catalogComparison.selected')} rows={Math.min(approved.length + 3, 8)} value={summary} />
                <div className="flex flex-col sm:flex-row gap-2">
                  <Button disabled={busy} onClick={() => handoff(false)}>{t('catalogComparison.copy')}</Button>
                  {onEdit && <Button variant="outline" disabled={busy} onClick={() => handoff(true)}>{t('catalogComparison.edit')}</Button>}
                </div>
              </div>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
