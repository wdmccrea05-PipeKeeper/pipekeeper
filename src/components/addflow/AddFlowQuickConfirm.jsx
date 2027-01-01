import React, { useState, useRef } from 'react';
import BulkPhotoAttachments from './BulkPhotoAttachments';
import {initialBulkPhotoSelection,uploadBulkPhotoAttachments} from './bulkPhotoAttachments';
import PipeProductionIntake from './PipeProductionIntake';
import {initialPipeProductionDraft,pipeProductionPayload} from '@/lib/valuation/pipeProductionIntake';
import { AlertTriangle, ArrowLeft, CheckCircle2, Loader2, PenLine, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { base44 } from '@/api/base44Client';
import { toast } from 'sonner';
import {useTranslation} from '@/components/i18n/safeTranslation';
import {readOwnedStorageRecords} from '@/lib/collection/storageScope';
import {reviewIntakeDuplicates} from '@/components/identify/intakeDuplicateReview';
import { barcodesMatch } from '@/platform/productNormalization';
import { useCurrentUser } from '@/components/hooks/useCurrentUser';

const ENTITIES = { blend: 'TobaccoBlend', pipe: 'Pipe', bottle: 'Bottle', cigar: 'Cigar', wine: 'Wine' };

function buildPipeNotes(result) {
  const extras = [];
  if (result?.line_series) extras.push(`Line/Series: ${result.line_series}`);
  if (result?.shape_number) extras.push(`Shape Number: ${result.shape_number}`);
  if (result?.stem_logo) extras.push(`Stem Logo: ${result.stem_logo}`);
  if (result?.material) extras.push(`Material: ${result.material}`);
  if (result?.era_date_range) extras.push(`Estimated Era: ${result.era_date_range}`);
  if (result?.dimensions) extras.push(`Dimensions: ${result.dimensions}`);

  const evidence = Array.isArray(result?.evidence_used) ? result.evidence_used : [];
  if (evidence.length > 0) extras.push(`Evidence: ${evidence.join('; ')}`);

  const uncertain = Array.isArray(result?.uncertain_fields) ? result.uncertain_fields : [];
  if (uncertain.length > 0) extras.push(`Uncertain Fields: ${uncertain.join(', ')}`);

  const notes = [result?.description, result?.notes].filter(Boolean).join('\n').trim();
  if (!extras.length) return notes || undefined;
  return [notes, extras.join('\n')].filter(Boolean).join('\n\n');
}

// Persist additional documented model facts only after explicitly confirming
// a verified catalog match. Never infer personal condition, serial number,
// acquisition price, packaging status or ownership details.
function documentedModelFields(itemType, result) {
  if (!result?._reference?.id) return {};
  const positive = value => typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : undefined;
  const oneOf = (value, allowed) => allowed.includes(value) ? value : undefined;
  if (itemType === 'blend') return {
    tobacco_components: Array.isArray(result.tobacco_components) &&
      result.tobacco_components.length > 0 && result.tobacco_components.length <= 20 &&
      result.tobacco_components.every(value => typeof value === 'string' && value.trim() && value.length <= 100)
        ? [...new Set(result.tobacco_components.map(value => value.trim()))] : undefined,
  };
  if (itemType === 'pipe') return {
    ...Object.fromEntries(['length_mm', 'weight_grams', 'bowl_height_mm', 'bowl_width_mm', 'bowl_diameter_mm', 'bowl_depth_mm'].map(key => [key, positive(result[key])])),
    bowlStyle: oneOf(result.bowl_style, ['Cylindrical (Straight Wall)', 'Conical (Tapered)', 'Rounded / Ball', 'Oval / Egg', 'Squat / Pot', 'Chimney (Tall)', 'Paneled', 'Faceted / Multi-Panel', 'Horn-Shaped', 'Freeform']),
    shankShape: oneOf(result.shank_shape, ['Round', 'Diamond', 'Square', 'Oval', 'Paneled / Faceted', 'Military / Army Mount', 'Freeform']),
    bend: oneOf(result.bend, ['Straight', '1/4 Bent', '1/2 Bent', '3/4 Bent', 'Full Bent', 'S-Bend']),
    sizeClass: oneOf(result.size_class, ['Vest Pocket', 'Small', 'Standard', 'Large', 'Magnum / XL', 'Churchwarden', 'MacArthur']),
  };
  if (itemType === 'cigar') return {
    length_inches: positive(result.length_inches),
    ring_gauge: positive(result.ring_gauge),
    factory: typeof result.factory === 'string' && result.factory.trim() ? result.factory : undefined,
  };
  if (itemType === 'bottle') return {
    edition: typeof result.edition === 'string' && result.edition.trim() ? result.edition : undefined,
  };
  return {};
}

export function buildRecord(itemType, result) {
  const clean = (v) => (v !== null && v !== undefined && v !== '') ? v : undefined;
  if (itemType === 'blend') return {
    ...documentedModelFields(itemType, result),
    name: result.name,
    manufacturer: clean(result.manufacturer),
    blend_type: clean(result.blend_type),
    strength: clean(result.strength),
    cut: clean(result.cut),
    rating: clean(result.rating),
    production_status: clean(result.production_status),
    aging_potential: clean(result.aging_potential),
    notes: clean(result.description),
    purchase_price: clean(result.purchase_price),
    barcode: clean(result.barcode),
    upc: clean(result.upc),
    ean: clean(result.ean),
  };
  if (itemType === 'pipe') return {
    ...documentedModelFields(itemType, result),
    name: result.name,
    maker: clean(result.maker),
    shape: clean(result.shape),
    bowl_material: clean(result.bowl_material),
    stem_material: clean(result.stem_material),
    finish: clean(result.finish),
    year_made: clean(result.year_made),
    condition: clean(result.condition),
    country_of_origin: clean(result.country_of_origin),
    estimated_value: clean(result.estimated_value),
    purchase_price: clean(result.purchase_price),
    notes: clean(buildPipeNotes(result)),
    barcode: clean(result.barcode),
    upc: clean(result.upc),
    ean: clean(result.ean),
    photos: Array.isArray(result.photos) ? result.photos.filter(Boolean) : [],
    stamping_photos: Array.isArray(result.stamping_photos) ? result.stamping_photos.filter(Boolean) : [],
  };
  if (itemType === 'bottle') return {
    ...documentedModelFields(itemType, result),
    name: result.name,
    distillery: clean(result.distillery),
    type: clean(result.whiskey_type || result.type),
    age: clean(result.age),
    abv: clean(result.abv),
    bottle_size: clean(result.bottle_size),
    region: clean(result.region),
    country: clean(result.country),
    notes: clean(result.description || result.notes),
    purchase_price: clean(result.purchase_price),
    barcode: clean(result.barcode),
    upc: clean(result.upc),
    ean: clean(result.ean),
  };
  if (itemType === 'cigar') return {
    ...documentedModelFields(itemType, result),
    name: result.name,
    brand: clean(result.brand),
    line: clean(result.line),
    vitola: clean(result.vitola),
    wrapper: clean(result.wrapper),
    binder: clean(result.binder),
    filler: clean(result.filler),
    country_of_origin: clean(result.country_of_origin),
    body: clean(result.body),
    strength: clean(result.strength),
    production_status: clean(result.production_status),
    release_type: clean(result.release_type),
    personal_notes: clean(result.description),
    purchase_price: clean(result.purchase_price),
    estimated_value: clean(result.estimated_value),
    barcode: clean(result.barcode),
    upc: clean(result.upc),
    ean: clean(result.ean),
  };
  if (itemType === 'wine') {
    const WINE_STYLE_ENUM = ['red', 'white', 'rosé', 'sparkling', 'dessert', 'fortified', 'orange', 'other'];
    const rawStyle = result.style || result.wine_type;
    const lowerStyle = rawStyle ? String(rawStyle).toLowerCase().trim() : '';
    const validStyle = lowerStyle
      ? (WINE_STYLE_ENUM.includes(lowerStyle) ? lowerStyle : 'other')
      : undefined;

    // producer is required by the Wine schema — default if the LLM omitted it
    const producerValue = clean(result.producer || result.winery)
      || (result.name ? result.name.split(' ')[0] : 'Unknown Producer');

    return {
      name: result.name,
      producer: producerValue,
      vintage: clean(result.vintage) ? Number(result.vintage) : undefined,
      varietal: clean(result.varietal || result.grape_variety),
      region: clean(result.region),
      appellation: clean(result.appellation),
      style: validStyle,
      abv: clean(result.abv) ? Number(result.abv) : undefined,
      notes: clean(result.description || result.notes),
      purchase_price: clean(result.purchase_price) ? Number(result.purchase_price) : undefined,
    };
  }
  return { name: result.name };
}

/**
 * Check for existing records that share the same barcode/upc/ean as the
 * incoming result. Returns an array of likely duplicates (may be empty).
 */
async function findDuplicatesByBarcode(itemType, result, account) {
  const entity = ENTITIES[itemType];
  const code = result.barcode || result.upc || result.ean;
  if (!entity || !code) return [];
  const me=await base44.auth.me();
  if(!account?.id||me?.id!==account.id||me?.email!==account.email)throw Error('Account changed');
  const allRecords=await readOwnedStorageRecords(base44.entities[entity],account);
  const current=await base44.auth.me();
  if(current?.id!==account.id||current?.email!==account.email)throw Error('Account changed');
  return allRecords.filter(r=>[r.barcode,r.upc,r.ean].some(value=>barcodesMatch(value,code)));
}

function MetaChip({ value }) {
  if (!value) return null;
  return (
    <span
      className="text-xs px-2.5 py-1 rounded-full"
      style={{ background: 'rgba(180,140,75,0.14)', color: 'rgba(212,165,116,0.9)', border: '1px solid rgba(180,140,75,0.24)' }}
    >
      {value}
    </span>
  );
}

function getChips(itemType, result) {
  if (itemType === 'blend') return [result.blend_type, result.strength].filter(Boolean);
  if (itemType === 'pipe') return [result.shape, result.shape_number, result.line_series, result.bowl_material].filter(Boolean);
  if (itemType === 'bottle') {
    const parts = [result.whiskey_type || result.type];
    if (result.age) parts.push(`${result.age} yr`);
    if (result.abv) parts.push(`${result.abv}%`);
    return parts.filter(Boolean);
  }
  if (itemType === 'cigar') return [result.vitola, result.wrapper, result.body].filter(Boolean);
  if (itemType === 'wine') {
    const parts = [result.style || result.wine_type, result.varietal || result.grape_variety];
    if (result.vintage) parts.push(String(result.vintage));
    return parts.filter(Boolean);
  }
  return [];
}

function getSubtitle(itemType, result) {
  if (itemType === 'blend') return result.manufacturer;
  if (itemType === 'pipe') return result.maker;
  if (itemType === 'bottle') return result.distillery;
  if (itemType === 'cigar') return result.brand;
  if (itemType === 'wine') return result.producer || result.winery;
  return '';
}

export default function AddFlowQuickConfirm({ itemType, typeLabel, result, onBack, onSearchAgain, onManual, onCreated, bulkPhotos=[] }) {
  const {t}=useTranslation();
  const [production,setProduction]=useState(()=>initialPipeProductionDraft(result,{verifiedReferenceOnly:true}));
  const [saving, setSaving] = useState(false);
  const [duplicates, setDuplicates] = useState(null); // null = not checked yet
  const [checkingDups, setCheckingDups] = useState(false);
  const { authAccount } = useCurrentUser();
  const createLock=useRef(false);
  const [selectedPhotos,setSelectedPhotos]=useState(()=>initialBulkPhotoSelection(bulkPhotos,itemType));
  const uploadCache=useRef(new Map());
  const bulkOwner=useRef(null);

  const resolveCreatedBy = async (cleanData) => {
    const me=await base44.auth.me();
    if(!authAccount?.id||me?.id!==authAccount.id||me?.email!==authAccount.email)throw Error('Account changed');
    if(selectedPhotos.length){
      if(bulkOwner.current&&(bulkOwner.current.id!==me.id||bulkOwner.current.email!==me.email))throw Error('Account changed');
      bulkOwner.current=me;
    }
    cleanData.created_by=me.email;
  };

  const validateProduction=()=>{if(itemType==='pipe')try{pipeProductionPayload(production);}catch{toast.error(t('fields.invalidEdition'));return false;}return true;};
  const handleCreate = async () => {
    if(!validateProduction())return;
    if(createLock.current||duplicates?.length)return;createLock.current=true;
    setSaving(true);
    try {
      // Duplicate check on first attempt (only when a barcode code is present)
      if (duplicates === null && (result?.barcode || result?.upc || result?.ean)) {
        setCheckingDups(true);
        const found = await findDuplicatesByBarcode(itemType, result, authAccount);
        setCheckingDups(false);
        setDuplicates(found);
        if (found.length > 0) {
          setSaving(false);
          return; // pause — user must explicitly choose
        }
      }

      if(duplicates===null && result?._fromIdentify && !(result?.barcode||result?.upc||result?.ean)){
        setCheckingDups(true);
        const me=await base44.auth.me();
        if(!authAccount?.id||me?.id!==authAccount.id||me?.email!==authAccount.email)throw Error('Account changed');
        const rows=await readOwnedStorageRecords(base44.entities[ENTITIES[itemType]],me);
        const current=await base44.auth.me();
        if(current?.id!==me.id||current?.email!==me.email)throw Error('Account changed');
        const found=reviewIntakeDuplicates(itemType,result,rows).filter(r=>r.status!=='differentVariant');
        setDuplicates(found);
        if(found.length)return;
      }
      const data = {...buildRecord(itemType, result),...(itemType==='pipe'?pipeProductionPayload(production):{})};
      const cleanData = Object.fromEntries(Object.entries(data).filter(([, v]) => v !== undefined));

      // Ensure created_by is set (required by Wine and other entities)
      await resolveCreatedBy(cleanData);
      Object.assign(cleanData,await uploadBulkPhotoAttachments(itemType,selectedPhotos,{name:cleanData.name,cache:uploadCache.current,verifyOwner:()=>resolveCreatedBy(cleanData)}));
      const record = await base44.entities[ENTITIES[itemType]].create(cleanData);
      toast.success(`${typeLabel} added!`);
      onCreated(record);
    } catch (e) {
      console.error('[AddFlowQuickConfirm] create failed:', e);
      toast.error(e?.message || 'Failed to create record', { duration: 6000 });
    } finally {
      setSaving(false);
      setCheckingDups(false);
      createLock.current=false;
    }
  };

  const handleCreateAnyway = async () => {
    if(!validateProduction())return;
    if(createLock.current)return;createLock.current=true;
    // Retain duplicate evidence if the explicit create attempt fails.
    setSaving(true);
    try {
      const data = {...buildRecord(itemType, result),...(itemType==='pipe'?pipeProductionPayload(production):{})};
      const cleanData = Object.fromEntries(Object.entries(data).filter(([, v]) => v !== undefined));
      await resolveCreatedBy(cleanData);
      Object.assign(cleanData,await uploadBulkPhotoAttachments(itemType,selectedPhotos,{name:cleanData.name,cache:uploadCache.current,verifyOwner:()=>resolveCreatedBy(cleanData)}));
      const record = await base44.entities[ENTITIES[itemType]].create(cleanData);
      toast.success(`${typeLabel} added!`);
      onCreated(record);
    } catch (e) {
      console.error('[AddFlowQuickConfirm] create-anyway failed:', e);
      toast.error(e?.message || 'Failed to create record', { duration: 6000 });
    } finally {
      setSaving(false);createLock.current=false;
    }
  };

  const chips = getChips(itemType, result);
  const subtitle = getSubtitle(itemType, result);
  const hasDuplicates = duplicates && duplicates.length > 0;

  return (
    <div className="flex flex-col">
      {/* Header */}
      <div className="flex items-center gap-3 px-6 pt-6 pb-5">
        <button
          onClick={onBack}
          disabled={saving||checkingDups}
          className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-white/10 transition-colors flex-shrink-0"
          style={{ color: 'rgba(224,216,200,0.6)' }}
        >
          <ArrowLeft className="w-4 h-4" />
        </button>
        <h2 className="text-lg font-bold min-w-0" style={{ color: '#F5F1E7', fontFamily: "'Georgia', serif" }}>
          Confirm {typeLabel}
        </h2>
      </div>

      <div className="mx-6" style={{ height: 1, background: 'rgba(180,140,75,0.12)' }} />

      <div className="px-6 py-6 flex flex-col gap-5">
        {/* Record preview */}
        <div
          className="rounded-2xl p-5"
          style={{
            background: 'linear-gradient(135deg, rgba(180,140,75,0.08), rgba(180,140,75,0.03))',
            border: '1px solid rgba(180,140,75,0.22)',
          }}
        >
          <p className="font-bold text-xl break-words" style={{ color: '#F5F1E7', fontFamily: "'Georgia', serif" }}>
            {result?.name}
          </p>
          {subtitle && (
            <p className="text-sm mt-1" style={{ color: 'rgba(212,165,116,0.8)' }}>{subtitle}</p>
          )}
          {chips.length > 0 && (
            <div className="flex flex-wrap gap-2 mt-3">
              {chips.map((chip) => <MetaChip key={chip} value={chip} />)}
            </div>
          )}
          {result?.description && (
            <p className="text-sm mt-3 leading-relaxed" style={{ color: 'rgba(224,216,200,0.62)' }}>
              {result.description}
            </p>
          )}
          {(result?.barcode || result?.upc) && (
            <p className="text-xs mt-3" style={{ color: 'rgba(224,216,200,0.4)', fontFamily: 'monospace' }}>
              {result.upc || result.barcode}
            </p>
          )}
          {itemType === 'pipe' && result?._identifyConfidence === 'low' && (
            <p className="text-xs mt-3" style={{ color: 'rgba(224,216,200,0.65)' }}>
              Low-confidence AI fields are shown as suggestions. Review details before saving.
            </p>
          )}
        </div>

        {itemType==='pipe'&&<PipeProductionIntake draft={production} onChange={setProduction} disabled={saving||checkingDups} />}

        {/* Duplicate warning */}
        {hasDuplicates && (
          <div
            className="rounded-2xl p-4 flex flex-col gap-3"
            style={{
              background: 'rgba(180,140,75,0.07)',
              border: '1px solid rgba(180,140,75,0.35)',
            }}
          >
            <div className="flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 mt-0.5 flex-shrink-0" style={{ color: '#D4A574' }} />
              <div className="min-w-0">
                <p className="text-sm font-semibold" style={{ color: '#F5F1E7' }}>
                  Possible duplicate detected
                </p>
                <p className="text-xs mt-0.5" style={{ color: 'rgba(224,216,200,0.6)' }}>
                  {duplicates.length === 1
                    ? `"${duplicates[0].name}" may match this item.`
                    : `${duplicates.length} existing records may match this item. Review before adding another.`}
                </p>
              </div>
            </div>
            <div className="flex gap-2">
              <Button size="sm" variant="outline" className="flex-1 h-9 text-xs" onClick={onBack} disabled={saving}>Review / go back</Button>
              <Button
                size="sm"
                variant="outline"
                className="flex-1 h-9 text-xs"
                onClick={handleCreateAnyway}
                disabled={saving}
                style={{ borderColor: 'rgba(180,140,75,0.25)', color: 'rgba(224,216,200,0.7)', background: 'transparent' }}
              >
                {saving ? <Loader2 className="w-3 h-3 mr-1 animate-spin" /> : null}
                Add Anyway
              </Button>
            </div>
          </div>
        )}

        {bulkPhotos.length>0&&<BulkPhotoAttachments files={bulkPhotos} kind={itemType} selected={selectedPhotos} onChange={setSelectedPhotos} disabled={saving||checkingDups}/>}
        {/* Primary action */}
        {!hasDuplicates && (
          <Button
            onClick={handleCreate}
            disabled={saving || checkingDups}
            className="w-full h-12 text-base"
            style={{ background: 'linear-gradient(135deg, rgba(46,125,92,1), rgba(36,105,76,1))', color: '#fff', fontWeight: 700 }}
          >
            {(saving || checkingDups) ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <CheckCircle2 className="w-4 h-4 mr-2" />}
            {checkingDups ? 'Checking…' : 'Add to Collection'}
          </Button>
        )}

        <div className="flex gap-3">
          <Button
            variant="outline"
            className="flex-1 h-10"
            onClick={onSearchAgain}
            disabled={saving || checkingDups}
            style={{ borderColor: 'rgba(180,140,75,0.25)', color: 'rgba(224,216,200,0.7)', background: 'transparent' }}
          >
            <RotateCcw className="w-3.5 h-3.5 mr-1.5" />
            Try Again
          </Button>
          <Button
            variant="outline"
            className="flex-1 h-10"
            onClick={onManual}
            disabled={saving || checkingDups}
            style={{ borderColor: 'rgba(180,140,75,0.25)', color: 'rgba(224,216,200,0.7)', background: 'transparent' }}
          >
            <PenLine className="w-3.5 h-3.5 mr-1.5" />
            Edit Details
          </Button>
        </div>
      </div>
      <div className="pb-2" />
    </div>
  );
}