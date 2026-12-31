import React, { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { X, Star, Plus } from 'lucide-react';
import { useTranslation } from '@/components/i18n/safeTranslation';
import { base44 } from '@/api/base44Client';
import { useCurrentUser } from '@/components/hooks/useCurrentUser';
import { useQuery } from '@tanstack/react-query';
import PhotoUploader from '@/components/PhotoUploader';
import { toast } from 'sonner';
import { normalizeCigarPayload } from '@/platform/normalizeCigarPayload';
import FormSection from '@/components/forms/FormSection';
import { readOwnedStorageRecords, requireOwnedStorageRecord, changeHumidorForm, buildHumidorFormPatch, HUMIDOR_POSITION_FIELDS } from '@/lib/collection/storageScope';

const DEFAULT_FORM = {
  name: '',
  brand: '',
  line: '',
  vitola: '',
  wrapper: '',
  binder: '',
  filler: '',
  country_of_origin: '',
  factory: '',
  length_inches: '',
  ring_gauge: '',
  body: '',
  strength: '',
  flavor_notes: [],
  production_status: '',
  release_type: '',
  purchase_source: '',
  purchase_date: '',
  purchase_price: '',
  purchase_price_type: 'total_paid',
  estimated_value: '',
  estimated_unit_value: '',
  estimated_total_value: '',
  replacement_cost_estimate: '',
  valuation_source: '',
  valuation_confidence: '',
  valuation_notes: '',
  valuation_updated_at: '',
  manual_valuation_override: '',
  manual_valuation_enabled: false,
  quantity: '',
  unit_type: '',
  cigars_per_package: '',
  singles_equivalent: '',
  humidor_id: '',
  humidor_tray: '',
  humidor_shelf: '',
  humidor_drawer: '',
  humidor_section: '',
  storage_notes: '',
  package_open: false,
  aging_start_date: '',
  ready_to_smoke_date: '',
  personal_notes: '',
  rating: 0,
  is_favorite: false,
  wishlist: false,
  shopping_list: false,
  restock_flag: false,
  not_for_me: false,
  barcode: '',
  upc: '',
  ean: '',
  aliases: [],
  photos: [],
  ai_excluded: false,
  public_visibility: false,
};

function FieldLabel({ children }) {
  return (
    <label className="ck-field-label">
      {children}
    </label>
  );
}

function FormField({ label, children }) {
  return (
    <div>
      <FieldLabel>{label}</FieldLabel>
      {children}
    </div>
  );
}

function StyledInput({ value, onChange, placeholder, type = 'text', ...props }) {
  return (
    <Input
      type={type}
      value={value}
      onChange={onChange}
      placeholder={placeholder}
      className="w-full"
      {...props}
    />
  );
}

function StyledTextarea({ value, onChange, placeholder, rows = 3 }) {
  return (
    <Textarea
      value={value}
      onChange={onChange}
      placeholder={placeholder}
      rows={rows}
      className="w-full resize-none"
    />
  );
}

function StyledSelect({ value, onValueChange, placeholder, children }) {
  return (
    <Select value={value || undefined} onValueChange={onValueChange}>
      <SelectTrigger>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent style={{ background: 'rgba(40,28,18,0.98)', border: '1px solid rgba(180,140,75,0.3)' }}>
        {children}
      </SelectContent>
    </Select>
  );
}

function StarRating({ value, onChange }) {
  return (
    <div className="flex items-center gap-1">
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          onClick={() => onChange(value === n ? 0 : n)}
          aria-label={`Rate ${n}`}
        >
          <Star
            className="w-5 h-5 transition-all"
            style={{ color: n <= value ? '#D4A574' : 'rgba(180,140,75,0.3)' }}
            fill={n <= value ? '#D4A574' : 'none'}
          />
        </button>
      ))}
      {value > 0 && (
        <span className="text-sm text-[#D4A574] ml-2 font-semibold">{value}/5</span>
      )}
    </div>
  );
}

function TagInput({ label, values, onChange, placeholder }) {
  const [input, setInput] = useState('');

  const add = () => {
    const trimmed = input.trim();
    if (trimmed && !values.includes(trimmed)) {
      onChange([...values, trimmed]);
    }
    setInput('');
  };

  const remove = (tag) => onChange(values.filter((v) => v !== tag));

  return (
    <div>
      <FieldLabel>{label}</FieldLabel>
      <div className="flex gap-2 mb-2">
        <Input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } }}
          placeholder={placeholder}
          style={{
            background: 'rgba(255,255,255,0.05)',
            border: '1px solid rgba(180,140,75,0.22)',
            color: '#F5F1E7',
            borderRadius: '0.5rem',
          }}
        />
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={add}
          style={{ border: '1px solid rgba(180,140,75,0.3)', color: '#D4A574' }}
        >
          <Plus className="w-4 h-4" />
        </Button>
      </div>
      {values.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {values.map((tag) => (
            <span
              key={tag}
              className="flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium"
              style={{ background: 'rgba(180,140,75,0.18)', border: '1px solid rgba(180,140,75,0.28)', color: '#F5F1E7' }}
            >
              {tag}
              <button type="button" onClick={() => remove(tag)} className="hover:text-red-400">
                <X className="w-3 h-3" />
              </button>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

function CheckToggle({ label, checked, onChange }) {
  return (
    <label className="flex items-center gap-2 cursor-pointer select-none">
      <div
        onClick={() => onChange(!checked)}
        className="w-10 h-5 rounded-full transition-all relative"
        style={{
          background: checked ? '#8C6B3F' : 'rgba(180,140,75,0.18)',
          border: '1px solid rgba(180,140,75,0.3)',
        }}
      >
        <div
          className="absolute top-0.5 w-4 h-4 rounded-full transition-all"
          style={{
            left: checked ? '1.25rem' : '0.125rem',
            background: checked ? '#D4A574' : 'rgba(224,216,200,0.45)',
          }}
        />
      </div>
      <span className="text-sm text-[#F5F1E7]">{label}</span>
    </label>
  );
}

export default function CigarForm({ cigar, onSubmit, onCancel }) {
  const { t } = useTranslation();
  const { user, authAccount } = useCurrentUser();

  const [form, setForm] = useState(() => {
    // Normalize cigar data: replace null values with empty strings to prevent
    // React's uncontrolled/controlled input warnings and save failures
    const sanitized = cigar
      ? Object.fromEntries(
          Object.entries(cigar).map(([k, v]) => [k, v === null ? '' : v])
        )
      : {};
    return {
      ...DEFAULT_FORM,
      ...sanitized,
      estimated_unit_value: sanitized.estimated_unit_value ?? sanitized.estimated_value ?? '',
      valuation_updated_at: sanitized.valuation_updated_at ? String(sanitized.valuation_updated_at).slice(0, 10) : '',
      flavor_notes: Array.isArray(cigar?.flavor_notes) ? cigar.flavor_notes : [],
      aliases: Array.isArray(cigar?.aliases) ? cigar.aliases : [],
      photos: Array.isArray(cigar?.photos) ? cigar.photos : [],
      rating: cigar?.rating ?? 0,
    };
  });

  const [saving, setSaving] = useState(false);
  const [aliasInput, setAliasInput] = useState(
    Array.isArray(cigar?.aliases) ? cigar.aliases.join(', ') : ''
  );

  // Re-sync form if the cigar prop loads asynchronously after mount
  useEffect(() => {
    if (!cigar) return;
    const sanitized = Object.fromEntries(
      Object.entries(cigar).map(([k, v]) => [k, v === null ? '' : v])
    );
    setForm({
      ...DEFAULT_FORM,
      ...sanitized,
      estimated_unit_value: sanitized.estimated_unit_value ?? sanitized.estimated_value ?? '',
      valuation_updated_at: sanitized.valuation_updated_at ? String(sanitized.valuation_updated_at).slice(0, 10) : '',
      flavor_notes: Array.isArray(cigar.flavor_notes) ? cigar.flavor_notes : [],
      aliases: Array.isArray(cigar.aliases) ? cigar.aliases : [],
      photos: Array.isArray(cigar.photos) ? cigar.photos : [],
      rating: cigar.rating ?? 0,
    });
    setAliasInput(Array.isArray(cigar.aliases) ? cigar.aliases.join(', ') : '');
  }, [cigar?.id]);

  // Smart defaults: set cigars_per_package when unit_type changes
  const PACKAGE_DEFAULTS = { single: 1, '5pack': 5, pack: 5, box: 20, bundle: 25, partial_pack: 5, partial_box: 20 };

  const handleUnitTypeChange = (val) => {
    setForm((f) => {
      const perPkg = val && PACKAGE_DEFAULTS[val] != null ? String(PACKAGE_DEFAULTS[val]) : f.cigars_per_package;
      const qty = f.quantity !== '' ? Number(f.quantity) : null;
      const cpp = perPkg !== '' ? Number(perPkg) : null;
      const autoSingles = !['partial_box', 'partial_pack'].includes(val) && qty !== null && cpp !== null ? String(qty * cpp) : f.singles_equivalent;
      return { ...f, unit_type: val, cigars_per_package: perPkg, singles_equivalent: autoSingles };
    });
  };

  // Auto-recalculate singles_equivalent when quantity or cigars_per_package changes (except partial_box)
  const handleQuantityOrCppChange = (field) => (e) => {
    const raw = e?.target ? e.target.value : e;
    setForm((f) => {
      const updated = { ...f, [field]: raw };
      if (updated.unit_type && !['partial_box', 'partial_pack'].includes(updated.unit_type)) {
        const qty = updated.quantity !== '' ? Number(updated.quantity) : null;
        const cpp = updated.cigars_per_package !== '' ? Number(updated.cigars_per_package) : null;
        if (qty !== null && cpp !== null && !Number.isNaN(qty) && !Number.isNaN(cpp)) {
          updated.singles_equivalent = String(qty * cpp);
        }
      }
      return updated;
    });
  };

  const { data: humidors = [], isError: humidorsError } = useQuery({
    queryKey: ['humidors', user?.email, 'owned-storage', authAccount?.id],
    queryFn: () => readOwnedStorageRecords(base44.entities.HumidorLocation, authAccount, { ownerMode: 'email', sort: 'name' }),
    enabled: !!user?.email,
    refetchOnMount: 'always',
  });

  const set = (field) => (e) =>
    setForm((f) => ({ ...f, [field]: e?.target ? e.target.value : e }));

  // New destination: old tray/shelf/drawer/section never follow automatically.
  const handleHumidorChange = (v) => setForm((f) => changeHumidorForm(f, v));

  const handleAliasBlur = () => {
    const arr = aliasInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    setForm((f) => ({ ...f, aliases: arr }));
  };

  const handlePhotos = (photoUrls) => {
    setForm((f) => ({ ...f, photos: photoUrls }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.name?.trim()) {
      toast.error(t('cigarForm.nameRequired', 'Cigar name is required'));
      return;
    }
    setSaving(true);
    try {
      const isCreate = !cigar?.id;
      const payload = normalizeCigarPayload(form, { isCreate });
      const storagePatch = buildHumidorFormPatch(form, cigar || {});
      // The normalizer drops empty strings; explicitly persist cleared position
      // fields and clear humidor assignment on edit, but avoid writing storage
      // fields if the user did not edit them.
      for (const key of ['humidor_id', ...HUMIDOR_POSITION_FIELDS]) delete payload[key];
      if (!isCreate) {
        const current = await requireOwnedStorageRecord(base44.entities.Cigar, authAccount, cigar.id);
        if (Object.keys(storagePatch).length && Object.keys(buildHumidorFormPatch(cigar, current)).length) {
          toast.error(t('storageZones.positionNeedsHumidor'));
          return;
        }
      }
      if (storagePatch.humidor_id) await requireOwnedStorageRecord(base44.entities.HumidorLocation, authAccount, storagePatch.humidor_id, 'email');
      if (isCreate) {
        for (const [key, value] of Object.entries(storagePatch)) { if (value !== null) payload[key] = value; }
      } else Object.assign(payload, storagePatch);

      let result;
      if (!isCreate) {
        result = await base44.entities.Cigar.update(cigar.id, {
          ...payload,
          created_by: cigar.created_by || user?.email,
        });
        toast.success(t('cigarForm.updated', 'Cigar updated'));
      } else {
        result = await base44.entities.Cigar.create({
          ...payload,
          created_by: user?.email,
        });
        toast.success(t('cigarForm.added', 'Cigar added to collection'));
      }
      if (typeof onSubmit === 'function') onSubmit(result || payload);
    } catch (err) {
      console.error('[CigarForm] save error:', err);
      toast.error(t('cigarForm.saveFailed', 'Failed to save cigar'));
    } finally {
      setSaving(false);
    }
  };

  const selectItemStyle = { color: '#F5F1E7', background: 'rgba(40,28,18,0.98)' };

  // Build summary strings for collapsed sections
  const identitySummary = [form.name, form.brand, form.vitola].filter(Boolean).join(' · ') || undefined;
  const constructionSummary = [form.wrapper, form.country_of_origin].filter(Boolean).join(' · ') || undefined;
  const profileSummary = [form.body, form.strength].filter(Boolean).map((v) => v.replace(/_/g, '-')).join(' · ') || undefined;
  const inventorySummary = form.singles_equivalent ? `${form.singles_equivalent} sticks` : undefined;
  const valuationSummary = form.estimated_unit_value || form.estimated_total_value || form.purchase_price
    ? 'Configured'
    : undefined;

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      {/* Section 1: Identity — open by default */}
      <FormSection title={t('cigarForm.identity', 'Identity')} summary={identitySummary} defaultOpen>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField label="Name *">
            <StyledInput value={form.name} onChange={set('name')} placeholder="e.g. Serie V" />
          </FormField>
          <FormField label="Brand">
            <StyledInput value={form.brand} onChange={set('brand')} placeholder="e.g. Oliva" />
          </FormField>
          <FormField label="Line / Series">
            <StyledInput value={form.line} onChange={set('line')} placeholder="e.g. Melanio" />
          </FormField>
          <FormField label="Vitola">
            <StyledInput value={form.vitola} onChange={set('vitola')} placeholder="e.g. Robusto" />
          </FormField>
        </div>
      </FormSection>

      {/* Section 2: Construction */}
      <FormSection title={t('cigarForm.construction', 'Construction')} summary={constructionSummary}>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField label="Wrapper">
            <StyledInput value={form.wrapper} onChange={set('wrapper')} placeholder="e.g. Maduro" />
          </FormField>
          <FormField label="Binder">
            <StyledInput value={form.binder} onChange={set('binder')} placeholder="e.g. Nicaraguan" />
          </FormField>
          <FormField label="Filler">
            <StyledInput value={form.filler} onChange={set('filler')} placeholder="e.g. Nicaraguan blend" />
          </FormField>
          <FormField label="Country of Origin">
            <StyledInput value={form.country_of_origin} onChange={set('country_of_origin')} placeholder="e.g. Nicaragua" />
          </FormField>
          <FormField label="Factory">
            <StyledInput value={form.factory} onChange={set('factory')} placeholder="e.g. TABACOS OLIVA" />
          </FormField>
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Length (in)">
              <StyledInput type="number" value={form.length_inches} onChange={set('length_inches')} placeholder="5.0" />
            </FormField>
            <FormField label="Ring Gauge">
              <StyledInput type="number" value={form.ring_gauge} onChange={set('ring_gauge')} placeholder="50" />
            </FormField>
          </div>
        </div>
      </FormSection>

      {/* Section 3: Profile */}
      <FormSection title={t('cigarForm.profile', 'Profile')} summary={profileSummary}>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField label="Body">
            <StyledSelect value={form.body} onValueChange={set('body')} placeholder={t('cigarForm.selectBody', 'Select body')}>
              {['mild', 'mild_medium', 'medium', 'medium_full', 'full'].map((v) => (
                <SelectItem key={v} value={v} style={selectItemStyle}>
                  {v.replace('_', '-').replace(/\b\w/g, (c) => c.toUpperCase())}
                </SelectItem>
              ))}
            </StyledSelect>
          </FormField>
          <FormField label="Strength">
            <StyledSelect value={form.strength} onValueChange={set('strength')} placeholder={t('cigarForm.selectStrength', 'Select strength')}>
              {['mild', 'mild_medium', 'medium', 'medium_full', 'full'].map((v) => (
                <SelectItem key={v} value={v} style={selectItemStyle}>
                  {v.replace('_', '-').replace(/\b\w/g, (c) => c.toUpperCase())}
                </SelectItem>
              ))}
            </StyledSelect>
          </FormField>
          <FormField label="Production Status">
            <StyledSelect value={form.production_status} onValueChange={set('production_status')} placeholder={t('cigarForm.selectStatus', 'Select status')}>
              {['discontinued', 'limited', 'regular_production', 'seasonal', 'unknown'].map((v) => (
                <SelectItem key={v} value={v} style={selectItemStyle}>
                  {v.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())}
                </SelectItem>
              ))}
            </StyledSelect>
          </FormField>
          <FormField label="Release Type">
            <StyledSelect value={form.release_type} onValueChange={set('release_type')} placeholder={t('cigarForm.selectReleaseType', 'Select release type')}>
              {['annual_release', 'collaboration', 'limited_edition', 'regular', 'special_release'].map((v) => (
                <SelectItem key={v} value={v} style={selectItemStyle}>
                  {v.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())}
                </SelectItem>
              ))}
            </StyledSelect>
          </FormField>
        </div>
        <TagInput
          label="Flavor Notes"
          values={form.flavor_notes}
          onChange={(val) => setForm((f) => ({ ...f, flavor_notes: val }))}
          placeholder={t('cigarForm.addNotePlaceholder', 'Add a note (press Enter)')}
        />
      </FormSection>

      {/* Section 4: Acquisition */}
      <FormSection title={t('cigarForm.acquisition', 'Acquisition')}>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField label="Purchase Source">
            <StyledInput value={form.purchase_source} onChange={set('purchase_source')} placeholder="e.g. Famous Smoke Shop" />
          </FormField>
          <FormField label="Purchase Date">
            <StyledInput type="date" value={form.purchase_date} onChange={set('purchase_date')} />
          </FormField>
          <FormField label="Purchase Price ($)">
            <StyledInput type="number" value={form.purchase_price} onChange={set('purchase_price')} placeholder="0.00" />
          </FormField>
          <FormField label="Purchase Price Type">
            <StyledSelect value={form.purchase_price_type} onValueChange={set('purchase_price_type')} placeholder={t('cigarForm.selectType', 'Select type')}>
              {['single', 'pack', 'box', 'bundle', 'total_paid'].map((v) => (
                <SelectItem key={v} value={v} style={selectItemStyle}>
                  {v.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())}
                </SelectItem>
              ))}
            </StyledSelect>
          </FormField>
        </div>
      </FormSection>

      <FormSection title={t('cigarForm.valuation', 'Valuation')} summary={valuationSummary}>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField label="Estimated Unit Value ($)">
            <StyledInput
              type="number"
              value={form.estimated_unit_value}
              onChange={(e) => {
                const value = e?.target ? e.target.value : e;
                setForm((f) => ({ ...f, estimated_unit_value: value, estimated_value: value }));
              }}
              placeholder="0.00"
            />
          </FormField>
          <FormField label="Estimated Total Value ($)">
            <StyledInput type="number" value={form.estimated_total_value} onChange={set('estimated_total_value')} placeholder="0.00" />
          </FormField>
          <FormField label="Replacement Cost Estimate ($)">
            <StyledInput type="number" value={form.replacement_cost_estimate} onChange={set('replacement_cost_estimate')} placeholder="0.00" />
          </FormField>
          <FormField label="Valuation Date">
            <StyledInput type="date" value={form.valuation_updated_at} onChange={set('valuation_updated_at')} />
          </FormField>
          <FormField label="Valuation Source">
            <StyledInput value={form.valuation_source} onChange={set('valuation_source')} placeholder={t('cigarForm.valueSourcePlaceholder', 'Receipt, retailer, manual estimate…')} />
          </FormField>
          <FormField label="Valuation Confidence">
            <StyledSelect value={form.valuation_confidence} onValueChange={set('valuation_confidence')} placeholder={t('cigarForm.selectConfidence', 'Select confidence')}>
              {['high', 'medium', 'low'].map((v) => (
                <SelectItem key={v} value={v} style={selectItemStyle}>
                  {v.replace(/\b\w/g, (c) => c.toUpperCase())}
                </SelectItem>
              ))}
            </StyledSelect>
          </FormField>
          <FormField label="Manual Override Value ($ per stick)">
            <StyledInput type="number" value={form.manual_valuation_override} onChange={set('manual_valuation_override')} placeholder="0.00" />
          </FormField>
          <FormField label="Manual Override">
            <CheckToggle
              label="Enable manual valuation override"
              checked={form.manual_valuation_enabled}
              onChange={(v) => setForm((f) => ({ ...f, manual_valuation_enabled: v }))}
            />
          </FormField>
        </div>
        <FormField label="Valuation Notes">
          <StyledTextarea value={form.valuation_notes} onChange={set('valuation_notes')} placeholder={t('cigarForm.valuationNotesPlaceholder', 'Notes about how this valuation was determined…')} rows={3} />
        </FormField>
      </FormSection>

      {/* Section 5: Inventory */}
      <FormSection title={t('cigarForm.inventory', 'Inventory')} summary={inventorySummary}>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField label="Unit Type">
            <StyledSelect value={form.unit_type} onValueChange={handleUnitTypeChange} placeholder={t('cigarForm.selectUnit', 'Select unit')}>
              {['single', '5pack', 'pack', 'box', 'bundle', 'partial_pack', 'partial_box'].map((v) => (
                <SelectItem key={v} value={v} style={selectItemStyle}>
                  {v.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())}
                </SelectItem>
              ))}
            </StyledSelect>
          </FormField>
          <FormField label="Quantity">
            <StyledInput type="number" value={form.quantity} onChange={handleQuantityOrCppChange('quantity')} placeholder="1" />
          </FormField>
          <FormField label="Cigars per Package">
            <StyledInput
              type="number"
              value={form.cigars_per_package}
              onChange={handleQuantityOrCppChange('cigars_per_package')}
              placeholder={form.unit_type === 'single' ? '1' : form.unit_type === '5pack' ? '5' : 'e.g. 20'}
            />
          </FormField>
            <FormField label={['partial_box', 'partial_pack'].includes(form.unit_type) ? 'Remaining Sticks' : 'Total Sticks'}>
              <StyledInput
                type="number"
                value={form.singles_equivalent}
                onChange={set('singles_equivalent')}
                placeholder={['partial_box', 'partial_pack'].includes(form.unit_type) ? 'e.g. 8' : 'Auto-calculated'}
              />
            </FormField>
            <FormField label="Opened / Partial Package">
              <CheckToggle label="Package open" checked={form.package_open} onChange={(v) => setForm((f) => ({ ...f, package_open: v }))} />
            </FormField>
            <FormField label="Humidor">
            <StyledSelect value={form.humidor_id || 'none'} onValueChange={handleHumidorChange} placeholder={t('cigarForm.selectHumidor', 'Select humidor')}>
              <SelectItem value="none" style={selectItemStyle}>None</SelectItem>
              {[...humidors].sort((a, b) => (a.name || '').localeCompare(b.name || '')).map((h) => (
                <SelectItem key={h.id} value={h.id} style={selectItemStyle}>
                  {h.name}
                </SelectItem>
              ))}
            </StyledSelect>
            </FormField>
            {humidorsError && <p role="alert" className="text-sm text-foreground">{t('storageZones.loadError')}</p>}
            <FormField label="Humidor Tray">
              <StyledInput value={form.humidor_tray} onChange={set('humidor_tray')} placeholder="e.g. Top Tray" />
            </FormField>
            <FormField label="Humidor Shelf">
              <StyledInput value={form.humidor_shelf} onChange={set('humidor_shelf')} placeholder="e.g. Shelf B" />
            </FormField>
            <FormField label="Humidor Drawer">
              <StyledInput value={form.humidor_drawer} onChange={set('humidor_drawer')} placeholder="e.g. Drawer 1" />
            </FormField>
            <FormField label="Humidor Section">
              <StyledInput value={form.humidor_section} onChange={set('humidor_section')} placeholder="e.g. Row 3" />
            </FormField>
            <FormField label="Aging Start Date">
            <StyledInput type="date" value={form.aging_start_date} onChange={set('aging_start_date')} />
          </FormField>
          <FormField label="Ready to Smoke Date">
            <StyledInput type="date" value={form.ready_to_smoke_date} onChange={set('ready_to_smoke_date')} />
          </FormField>
        </div>
        <FormField label="Storage Notes">
          <StyledTextarea value={form.storage_notes} onChange={set('storage_notes')} placeholder={t('cigarForm.storagePlaceholder', 'Storage conditions, shelf placement…')} rows={2} />
        </FormField>
      </FormSection>

      {/* Section 6: Notes & Tags */}
      <FormSection title={t('cigarForm.notesTags', 'Notes & Tags')}>
        <FormField label="Personal Notes">
          <StyledTextarea value={form.personal_notes} onChange={set('personal_notes')} placeholder={t('cigarForm.tastingPlaceholder', 'Tasting impressions, context…')} rows={4} />
        </FormField>
        <div>
          <FieldLabel>{t('cigarForm.rating', 'Rating')}</FieldLabel>
          <StarRating value={form.rating} onChange={(val) => setForm((f) => ({ ...f, rating: val }))} />
        </div>
        <div className="flex flex-wrap gap-4 pt-1">
          <CheckToggle label="Favorite" checked={form.is_favorite} onChange={(v) => setForm((f) => ({ ...f, is_favorite: v }))} />
          <CheckToggle label="Wishlist" checked={form.wishlist} onChange={(v) => setForm((f) => ({ ...f, wishlist: v }))} />
          <CheckToggle label="Shopping List" checked={form.shopping_list} onChange={(v) => setForm((f) => ({ ...f, shopping_list: v }))} />
          <CheckToggle label="Restock Flag" checked={form.restock_flag} onChange={(v) => setForm((f) => ({ ...f, restock_flag: v }))} />
          <CheckToggle label="Not for Me" checked={form.not_for_me} onChange={(v) => setForm((f) => ({ ...f, not_for_me: v, ai_excluded: v }))} />
        </div>
      </FormSection>

      {/* Section 7: Identifiers */}
      <FormSection title={t('cigarForm.identifiers', 'Identifiers')}>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <FormField label="Barcode">
            <StyledInput value={form.barcode} onChange={set('barcode')} placeholder={t('cigarForm.barcodePlaceholder', 'Barcode')} />
          </FormField>
          <FormField label="UPC">
            <StyledInput value={form.upc} onChange={set('upc')} placeholder="UPC" />
          </FormField>
          <FormField label="EAN">
            <StyledInput value={form.ean} onChange={set('ean')} placeholder="EAN" />
          </FormField>
        </div>
        <FormField label="Aliases (comma-separated)">
          <StyledInput
            value={aliasInput}
            onChange={(e) => setAliasInput(e.target.value)}
            onBlur={handleAliasBlur}
            placeholder={t('cigarForm.alternateNamesPlaceholder', 'Alternate names, SKUs…')}
          />
        </FormField>
      </FormSection>

      {/* Section 8: Photos */}
      <FormSection title={t('cigarForm.photos', 'Photos')}>
        <PhotoUploader
          existingPhotos={form.photos}
          onPhotosSelected={handlePhotos}
          maxPhotos={10}
          recordType="cigar"
          recordData={cigar}
        />
      </FormSection>

      {/* Actions */}
      <div className="ck-action-footer">
        {typeof onCancel === 'function' && (
          <Button type="button" variant="ghost" onClick={onCancel} style={{ color: 'rgba(224,216,200,0.7)' }}>
            {t('common.cancel')}
          </Button>
        )}
        <Button
          type="submit"
          disabled={saving}
          style={{
            background: 'linear-gradient(135deg, #8C6B3F, #6B4F2E)',
            border: '1px solid rgba(180,140,75,0.4)',
            color: '#F5F1E7',
            fontWeight: 600,
          }}
        >
          {saving ? 'Saving…' : cigar?.id ? 'Update Cigar' : 'Add Cigar'}
        </Button>
      </div>
    </form>
  );
}