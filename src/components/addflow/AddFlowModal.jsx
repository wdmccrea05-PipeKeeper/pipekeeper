import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import AddFlowChoice from './AddFlowChoice';
import AddFlowQuickSearch from './AddFlowQuickSearch';
import AddFlowQuickConfirm from './AddFlowQuickConfirm';
import AddFlowManualBasic from './AddFlowManualBasic';
import AddFlowManualDetails from './AddFlowManualDetails';
import AddFlowManualImages from './AddFlowManualImages';
import AddFlowIdentify from './AddFlowIdentify';
import InventoryStep from '@/components/inventory/InventoryStep';
import { buildQuickAddPayload, buildValuationSeedData } from '@/components/identify/identifyEngine';
import { applyIdentifyConfidencePolicy } from './identifyPrefillPolicy';

const TYPE_LABELS = {
  pipe: 'Pipe',
  blend: 'Blend',
  bottle: 'Bottle',
  cigar: 'Cigar',
  wine: 'Wine',
};

function getInventoryStepName(itemType, mode) {
  if (itemType === 'blend') return mode === 'quick' ? 'inventoryQuick' : 'inventoryManual';
  if (itemType === 'bottle') return mode === 'quick' ? 'inventoryQuick' : 'inventoryManual';
  if (itemType === 'wine') return mode === 'quick' ? 'inventoryQuick' : 'inventoryManual';
  if (itemType === 'cigar') return mode === 'manual' ? 'inventoryManual' : null;
  if (itemType === 'pipe') return mode === 'manual' ? 'inventoryManual' : null;
  return null;
}

export default function AddFlowModal({ open, onClose, onCreated, initialItemType }) {
  const navigate = useNavigate();
  const [step, setStep] = useState('choice');
  const [itemType, setItemType] = useState(initialItemType || 'blend');
  const [searchResult, setSearchResult] = useState(null);
  const [wizardData, setWizardData] = useState({});
  const [bulkRows,setBulkRows]=useState([]);
  const [bulkGroups,setBulkGroups]=useState([]);
  const [bulkActive,setBulkActive]=useState(null);
  const selectedBulkFiles=bulkGroups.find(group=>group.id===bulkActive)?.files || [];

  useEffect(() => {
    if (!open) return;
    setItemType(initialItemType || 'blend');
    setStep('choice');
    setSearchResult(null);
    setWizardData({});
    setBulkRows([]);setBulkGroups([]);setBulkActive(null);
  }, [open, initialItemType]);

  const sharedProps = {
    itemType,
    typeLabel: TYPE_LABELS[itemType],
    onClose,
  };

  // Quick confirmation has already created a real record before the optional
  // inventory/images steps. Closing there must refresh the collection.
  const close = () => {
    if (wizardData._quickRecord?.id && ['inventoryQuick','imagesQuick'].includes(step)) onCreated?.(wizardData._quickRecord);
    onClose?.();
  };
  const returnToBatch = () => {
    setBulkActive(null);setSearchResult(null);setWizardData({_identifyInitialMode:'bulk'});setStep('identify');
  };

  const goToRecord = (record) => {
    onCreated?.(record);
    if(bulkActive && record?.id){
      setBulkRows(rows=>rows.filter(row=>row.id!==bulkActive));
      setBulkGroups(groups=>groups.filter(group=>group.id!==bulkActive));
      returnToBatch();return;
    }
    onClose?.();

    if (!record?.id) return;
    if (itemType === 'wine') {
      navigate(`/Wines?highlight=${encodeURIComponent(record.id)}`);
      return;
    }
    const route =
      itemType === 'blend'
        ? '/TobaccoDetail'
        : itemType === 'pipe'
          ? '/PipeDetail'
          : itemType === 'cigar'
            ? '/CigarDetail'
            : '/BottleDetail';

    navigate(`${route}?id=${encodeURIComponent(record.id)}`);
  };

  const goBack = () => {
    // Never return to a create button after a successful quick record create.
    if(step==='inventoryQuick'&&wizardData._quickRecord?.id){goToRecord(wizardData._quickRecord);return;}
    if(bulkActive&&(step==='identifyConfirm'||step==='manualBasic')){returnToBatch();return;}
    if(step==='identify')setBulkActive(null);
    const previous = {
      quickSearch: 'choice',
      quickConfirm: 'quickSearch',
      identify: 'choice',
      identifyConfirm: 'identify',
      inventoryQuick: 'quickConfirm',
      manualBasic: 'choice',
      manualDetails: 'manualBasic',
      inventoryManual: 'manualDetails',
      manualImages: (itemType === 'blend' || itemType === 'bottle' || itemType === 'wine' || itemType === 'pipe' || itemType === 'cigar') ? 'inventoryManual' : 'manualDetails',
      imagesQuick: itemType === 'blend' || itemType === 'bottle' || itemType === 'wine' ? 'inventoryQuick' : 'quickConfirm',
    };

    const next = previous[step];
    if (next) setStep(next);
    else close();
  };

  const saveStepData = (patch) => {
    setWizardData((prev) => ({ ...prev, ...patch }));
  };

  return (
    <Dialog open={open} onOpenChange={(value) => !value && close()}>
      <DialogContent
        className="max-w-lg w-full p-0 overflow-hidden"
        style={{
          background: 'linear-gradient(180deg, rgba(34,23,15,0.99) 0%, rgba(20,13,8,1) 100%)',
          border: '1px solid rgba(180,140,75,0.24)',
          boxShadow: '0 28px 72px rgba(0,0,0,0.75)',
          borderRadius: '1.25rem',
          maxHeight: 'calc(100dvh - 32px)',
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        <div
          className="overflow-y-auto flex-1"
          style={{
            overscrollBehavior: 'contain',
            WebkitOverflowScrolling: 'touch',
          }}
        >
          {step === 'choice' && (
            <AddFlowChoice
              {...sharedProps}
              onQuickAdd={() => {setBulkActive(null);setWizardData({});setSearchResult(null);setStep('quickSearch');}}
              onManualAdd={() => {setBulkActive(null);setWizardData({});setSearchResult(null);setStep('manualBasic');}}
              onScanUPC={() => { setBulkActive(null);setStep('identify'); setWizardData({ _identifyInitialMode: 'upc' }); }}
              onBulkIdentify={() => {setBulkActive(null);setStep('identify');setWizardData({_identifyInitialMode:'bulk'});}}
              onPhotoIdentify={() => {setBulkActive(null); setStep('identify'); setWizardData({ _identifyInitialMode: 'photo' }); }}
            />
          )}

          {step === 'quickSearch' && (
            <AddFlowQuickSearch
              {...sharedProps}
              onBack={goBack}
              onSelect={(result) => {
                setSearchResult(result);
                setStep('quickConfirm');
              }}
              onManual={() => setStep('manualBasic')}
            />
          )}

          {step === 'identify' && (
            <AddFlowIdentify
              {...sharedProps}
              initialMode={wizardData._identifyInitialMode || 'selector'}
              bulkRows={bulkRows} onBulkRows={setBulkRows} bulkGroups={bulkGroups} onBulkGroups={setBulkGroups} onBulkActive={id=>{setBulkActive(id);if(id)saveStepData({_identifyInitialMode:'bulk'});}}
              onBack={goBack}
              onManual={() => setStep('manualBasic')}
              onSelected={(candidate, identifyResult) => {
                // A reviewed photo draft or explicitly chosen verified reference has
                // a bounded schema-safe payload and source notes. No inferred value
                // or temporary photo URL is written into the collector's record.
                const reviewedPayload = candidate.referenceReviewPayload || candidate.photoReviewPayload;
                if (reviewedPayload) {
                  const draft = { ...reviewedPayload, _fromIdentify: true, _identifyConfidence: candidate.candidateConfidence || identifyResult?.confidence };
                  setSearchResult(draft);
                  saveStepData(draft);
                  setStep('identifyConfirm');
                  return;
                }
                const basePayload = buildQuickAddPayload(candidate, itemType);
                const payload = applyIdentifyConfidencePolicy(itemType, basePayload, identifyResult);
                const valuationSeed = buildValuationSeedData(candidate, itemType);
                setSearchResult({ ...payload, ...valuationSeed, _fromIdentify: true });
                saveStepData({ ...payload, ...valuationSeed, _identifyResult: identifyResult });
                setStep('identifyConfirm');
              }}
            />
          )}

          {step === 'identifyConfirm' && (
            <AddFlowQuickConfirm
              {...sharedProps}
              onBack={goBack}
              result={searchResult}
              bulkPhotos={selectedBulkFiles}
              onSearchAgain={() => bulkActive?returnToBatch():setStep('identify')}
              onManual={() => setStep('manualBasic')}
              onCreated={(record) => {
                const nextInventory = getInventoryStepName(itemType, 'quick');
                if (!nextInventory) {
                  goToRecord(record);
                  return;
                }
                saveStepData({
                  _quickRecord: { id: record.id, name: record.name },
                  ...searchResult,
                  photos:record.photos, photo:record.photo, logo:record.logo,
                });
                setStep(nextInventory);
              }}
            />
          )}

          {step === 'quickConfirm' && (
            <AddFlowQuickConfirm
              {...sharedProps}
              onBack={goBack}
              result={searchResult}
              onSearchAgain={() => setStep('quickSearch')}
              onManual={() => setStep('manualBasic')}
              onCreated={(record) => {
                const nextInventory = getInventoryStepName(itemType, 'quick');
                if (!nextInventory) {
                  goToRecord(record);
                  return;
                }

                saveStepData({
                  _quickRecord: { id: record.id, name: record.name },
                  name: record.name || searchResult?.name,
                  manufacturer: record.manufacturer || searchResult?.manufacturer,
                  maker: record.maker || searchResult?.maker,
                  distillery: record.distillery || searchResult?.distillery,
                  producer: record.producer || searchResult?.producer,
                  blend_type: searchResult?.blend_type,
                  cut: searchResult?.cut,
                  strength: searchResult?.strength,
                  flavor_notes: searchResult?.flavor_notes,
                  shape: searchResult?.shape,
                  bowl_material: searchResult?.bowl_material,
                  type: searchResult?.whiskey_type,
                  age: searchResult?.age,
                  abv: searchResult?.abv,
                  vintage: searchResult?.vintage,
                  varietal: searchResult?.varietal,
                  region: searchResult?.region,
                  style: searchResult?.style,
                });

                setStep(nextInventory);
              }}
            />
          )}

          {step === 'manualBasic' && (
            <AddFlowManualBasic
              {...sharedProps}
              onBack={goBack}
              onClose={close}
              data={wizardData}
              onNext={(data) => {
                saveStepData(data);
                setStep('manualDetails');
              }}
            />
          )}

          {step === 'manualDetails' && (
            <AddFlowManualDetails
              {...sharedProps}
              onBack={goBack}
              onClose={close}
              data={wizardData}
              onNext={(data) => {
                saveStepData(data);
                const nextInventory = getInventoryStepName(itemType, 'manual');
                setStep(nextInventory || 'manualImages');
              }}
            />
          )}

          {step === 'inventoryQuick' && (<>
            {wizardData._quickRecord?.id&&<p role="status" className="px-6 pt-4 text-sm text-emerald-300">Your record is already saved. Continue to add inventory details, or go back to finish without additional details.</p>}
            <InventoryStep
              moduleType={itemType}
              stepLabel="Inventory — Step 3 of 4"
              data={wizardData}
              onBack={goBack}
              onNext={(inventoryData) => {
                saveStepData(inventoryData);
                setStep(itemType === 'pipe' ? 'manualImages' : 'imagesQuick');
              }}
            /></>
          )}

          {step === 'inventoryManual' && (
            <InventoryStep
              moduleType={itemType}
              stepLabel={itemType === 'pipe' ? 'Ownership — Step 3 of 4' : 'Inventory — Step 3 of 4'}
              data={wizardData}
              onBack={goBack}
              onNext={(inventoryData) => {
                saveStepData(inventoryData);
                setStep('manualImages');
              }}
            />
          )}

          {step === 'imagesQuick' && (
            <AddFlowManualImages
              {...sharedProps}
              data={wizardData}
              onBack={goBack}
              onCreated={goToRecord}
            />
          )}

          {step === 'manualImages' && (
            <AddFlowManualImages
              {...sharedProps}
              bulkPhotos={selectedBulkFiles}
              data={wizardData}
              onBack={goBack}
              onCreated={goToRecord}
            />
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}