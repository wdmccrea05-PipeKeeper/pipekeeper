import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronDown, Clock, ExternalLink, X } from 'lucide-react';
import { ACTION_LABELS } from '@/lib/actions/actionLabels';

const PALETTE = {
  dark: {
    card: 'rgba(255,255,255,0.035)',
    border: 'rgba(180,140,75,0.18)',
    borderSelected: 'rgba(198,161,91,0.5)',
    title: '#F5F1E7',
    body: '#CFC8B8',
    hint: 'rgba(224,216,200,0.72)',
    badgeBg: 'rgba(255,255,255,0.06)',
    badgeText: 'rgba(224,216,200,0.78)',
    deferredBg: 'rgba(198,161,91,0.16)',
    deferredText: '#D4A574',
    accent: '#C6A15B',
    buttonBg: 'transparent',
    buttonText: '#E8E1D2',
    buttonBorder: 'rgba(180,140,75,0.36)',
    mutedButtonText: '#D6CEBE',
    mutedButtonBorder: 'rgba(180,140,75,0.26)',
    fieldBg: '#241913',
    fieldText: '#F5F1E7',
    fieldBorder: 'rgba(180,140,75,0.3)',
  },
  paper: {
    card: '#fbf5e9',
    border: 'rgba(167,124,63,0.32)',
    borderSelected: '#8a6428',
    title: '#24282a',
    body: '#3d4244',
    hint: '#5a5f60',
    badgeBg: 'rgba(36,40,42,0.08)',
    badgeText: '#3d4244',
    deferredBg: 'rgba(167,124,63,0.2)',
    deferredText: '#6b4a1f',
    accent: '#6b4a1f',
    buttonBg: '#fffdf7',
    buttonText: '#24282a',
    buttonBorder: 'rgba(36,40,42,0.28)',
    mutedButtonText: '#3d4244',
    mutedButtonBorder: 'rgba(36,40,42,0.22)',
    fieldBg: '#ffffff',
    fieldText: '#24282a',
    fieldBorder: 'rgba(36,40,42,0.3)',
  },
};

/**
 * One finding in a review list.
 *
 * Selectable when it can be fixed here, a plain row with links when it can only
 * be documented on the record. Defer and dismiss are always available and never
 * change the record.
 */
export default function FindingRow({
  finding,
  selected = false,
  onSelect,
  status = null,
  busy = false,
  onDefer,
  onDismiss,
  alternatives = {},
  onAlternative,
  variant = 'dark',
}) {
  const [showWhy, setShowWhy] = useState(false);
  const actionable = (finding?.actions || []).length > 0;
  const deferred = status === 'deferred';
  const c = PALETTE[variant] || PALETTE.dark;

  return (
    <div
      className="rounded-[14px] p-3.5 sm:p-4 min-w-0"
      style={{
        background: c.card,
        border: `1px solid ${selected ? c.borderSelected : c.border}`,
      }}
    >
      <div className="flex items-start gap-3 min-w-0">
        {actionable && onSelect ? (
          <input
            type="checkbox"
            checked={selected}
            onChange={() => onSelect(!selected)}
            disabled={busy}
            className="mt-1 shrink-0"
            style={{ width: 22, height: 22, accentColor: '#705d39' }}
            aria-label={finding?.title}
          />
        ) : (
          <span className="mt-1 shrink-0" style={{ width: 20 }} aria-hidden="true" />
        )}

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-[15px] sm:text-[16px] font-semibold leading-snug break-words" style={{ color: c.title }}>
              {finding?.title}
            </p>
            {deferred && (
              <span
                className="text-[11px] uppercase tracking-[0.08em] px-2 py-0.5 rounded font-semibold"
                style={{ background: c.deferredBg, color: c.deferredText }}
              >
                {ACTION_LABELS.deferred}
              </span>
            )}
            {!actionable && (
              <span
                className="text-[11px] uppercase tracking-[0.08em] px-2 py-0.5 rounded font-semibold"
                style={{ background: c.badgeBg, color: c.badgeText }}
              >
                On the record
              </span>
            )}
          </div>

          {finding?.description && (
            <p className="text-[14px] leading-6 mt-1.5 break-words" style={{ color: c.body }}>
              {finding.description}
            </p>
          )}
          {finding?.hint && (
            <p className="text-[13px] leading-5 mt-1 break-words" style={{ color: c.hint }}>
              {finding.hint}
            </p>
          )}

          {selected && (finding.actions || []).map((action) =>
            action.alternatives?.length ? (
              <label key={action.id} className="mt-2 block text-[13px] font-medium" style={{ color: c.body }}>
                Choose a location
                <select
                  aria-label={`Location for ${finding.recordName}`}
                  value={alternatives[action.id] || ''}
                  onChange={(event) => onAlternative?.(action.id, event.target.value)}
                  disabled={busy}
                  className="mt-1 block w-full rounded-lg p-2 text-sm"
                  style={{ background: c.fieldBg, color: c.fieldText, border: `1px solid ${c.fieldBorder}` }}
                >
                  <option value="">Select a location</option>
                  {action.alternatives.map((alternative) => (
                    <option key={alternative.id} value={alternative.id}>{alternative.label}</option>
                  ))}
                </select>
              </label>
            ) : null
          )}

          {actionable && (
            <>
              <button
                type="button"
                onClick={() => setShowWhy((open) => !open)}
                aria-expanded={showWhy}
                className="mt-2 inline-flex items-center gap-1 text-[13px] font-semibold"
                style={{ color: c.accent, background: 'transparent', border: 'none', padding: 0, minHeight: 36 }}
              >
                <ChevronDown
                  className="w-4 h-4"
                  style={{ transform: showWhy ? 'rotate(180deg)' : 'none', transition: 'transform 150ms' }}
                />
                {showWhy ? ACTION_LABELS.hideExplanation : ACTION_LABELS.explain}
              </button>
              {showWhy && (
                <div className="mt-1.5 space-y-1">
                  {(finding.actions || []).map((action) => (
                    <p key={action.id} className="text-[13.5px] leading-6 break-words" style={{ color: c.body }}>
                      {action.rationale || action.description}
                    </p>
                  ))}
                </div>
              )}
            </>
          )}

          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            {(finding?.links || []).map((link) => (
              <Link
                key={link.to}
                to={link.to}
                className="inline-flex items-center gap-1.5 text-[13.5px] font-semibold min-h-[44px] py-2 underline decoration-dotted underline-offset-4"
                style={{ color: c.accent }}
              >
                <ExternalLink className="w-4 h-4" /> {link.label || ACTION_LABELS.viewRecords}
              </Link>
            ))}
            {onDefer && (
              <button
                type="button"
                onClick={() => onDefer(finding)}
                disabled={busy}
                className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-[13.5px] font-semibold min-h-[44px]"
                style={{ background: c.buttonBg, color: c.buttonText, border: `1px solid ${c.buttonBorder}` }}
              >
                <Clock className="w-4 h-4" /> {ACTION_LABELS.defer}
              </button>
            )}
            {onDismiss && (
              <button
                type="button"
                onClick={() => onDismiss(finding)}
                disabled={busy}
                className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-[13.5px] font-semibold min-h-[44px]"
                style={{ background: c.buttonBg, color: c.mutedButtonText, border: `1px solid ${c.mutedButtonBorder}` }}
              >
                <X className="w-4 h-4" /> {ACTION_LABELS.dismiss}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}