import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import AddFlowIdentify from './AddFlowIdentify';

const { entitlements, identify, catalog, validate } = vi.hoisted(() => ({
  entitlements: vi.fn(), identify: vi.fn(), catalog: vi.fn(), validate: vi.fn(),
}));
vi.mock('@/components/hooks/useEntitlements', () => ({ useEntitlements: entitlements }));
vi.mock('@/components/subscription/FeatureGate', () => ({ default: () => <div>Not available</div> }));
vi.mock('@/components/i18n/safeTranslation', () => ({ useTranslation: () => ({ t: key => key }) }));
vi.mock('@/components/identify/identifyEngine', () => ({ identifyByUPC: vi.fn(), identifyByImage: identify, normalizeSingleCandidate: raw=>raw }));
vi.mock('@/components/identify/imageLookup', () => ({ validateIdentifyImages: validate }));
vi.mock('@/components/identify/referenceLookup', () => ({ lookupCommercialReferenceName: catalog }));
vi.mock('@/components/identify/BarcodeScannerModal', () => ({ default: () => null, canAttemptLiveBarcodeScan: () => false }));
const props={itemType:'wine',typeLabel:'Wine',initialMode:'photo',onBack:vi.fn(),onManual:vi.fn(),onSelected:vi.fn()};
beforeEach(()=>{
  vi.clearAllMocks();
  entitlements.mockReturnValue({tier:'pro',canUse:()=>true});
  identify.mockResolvedValue({photoSource:true,confidence:'high',confidenceScore:90,candidates:[{
    name:'Example Wine',maker:'Producer',candidateConfidenceScore:90,photoReviewPayload:{name:'Example Wine',producer:'Producer'},
    details:{evidence_used:['Wine label']},
  }]});
  catalog.mockResolvedValue([]);
});
afterEach(cleanup);
describe('photo add entry and explicit review',()=>{
  it.each(['photo','upc','selector'])('blocks direct %s mode for non-entitled user', initialMode=>{
    entitlements.mockReturnValue({tier:'free',canUse:()=>false});
    const {container}=render(<AddFlowIdentify {...props} initialMode={initialMode}/>);
    expect(screen.getByText('Not available')).toBeTruthy();
    expect(container.querySelector('input[type=file]')).toBeNull();
    expect(screen.getByText('addFlow.addManually')).toBeTruthy();
    expect(identify).not.toHaveBeenCalled();
  });
  it('keeps selected photos local until Analyze; requires manual candidate and catalog actions', async ()=>{
    const {container}=render(<AddFlowIdentify {...props}/>);
    const input=container.querySelector('input[type=file][multiple]');
    fireEvent.change(input,{target:{files:[new File(['img'],'item.jpg',{type:'image/jpeg'})]}});
    expect(validate).toHaveBeenCalledTimes(1);
    expect(identify).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText('photoReview.analyze'));
    await waitFor(()=>expect(screen.getByText('Example Wine')).toBeTruthy());
    expect(identify).toHaveBeenCalledTimes(1);
    expect(catalog).not.toHaveBeenCalled();
    expect(props.onSelected).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText('photoReview.catalogSearch'));
    await waitFor(()=>expect(catalog).toHaveBeenCalledTimes(1));
    fireEvent.click(screen.getByText('Example Wine'));
    expect(props.onSelected).toHaveBeenCalledTimes(1);
  });
});
