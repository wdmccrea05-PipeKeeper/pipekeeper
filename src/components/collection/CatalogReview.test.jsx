import React from 'react';
import {describe,it,expect,vi,beforeEach,afterEach} from 'vitest';
import {cleanup,fireEvent,render,screen,waitFor} from '@testing-library/react';
import {RecordCatalogReview,CollectionCatalogReview} from './CatalogReview';
const mocks=vi.hoisted(()=>({scan:vi.fn(),commit:vi.fn(),invalidate:vi.fn(),auth:{id:'owner',email:'owner@example.com'},save:vi.fn()}));
vi.mock('@/api/base44Client',()=>({base44:{}}));
vi.mock('@/components/hooks/useCurrentUser',()=>({useCurrentUser:()=>({authAccount:mocks.auth,user:{id:'profile-not-auth'}})}));
vi.mock('@/components/hooks/useEnabledModules',()=>({useEnabledModules:()=>({enabledModuleKeys:['pipekeeper','winekeeper'],isLoading:false})}));
vi.mock('@tanstack/react-query',()=>({useQueryClient:()=>({invalidateQueries:mocks.invalidate})}));
vi.mock('@/components/i18n/safeTranslation',async()=>{
 const {catalogComparisonTranslations}=await import('@/components/i18n/locales/catalogComparison.jsx');
 const {catalogReviewTranslations}=await import('@/components/i18n/locales/catalogReview.jsx');
 const dict={...catalogComparisonTranslations.en,...catalogReviewTranslations.en,enrichButton:{action:'Enrich'},common:{loading:'Loading'}};
 return {useTranslation:()=>({t:(key,vars)=>Object.entries(vars||{}).reduce((s,[k,v])=>s.replaceAll('{'+k+'}',String(v)),key.split('.').reduce((a,b)=>a?.[b],dict)||key)})};
});
vi.mock('@/components/ui/dialog',async()=>{
 const R=await import('react'); const ctx=R.createContext(false);
 return {Dialog:({open,children})=><ctx.Provider value={open}>{children}</ctx.Provider>,DialogContent:({children})=>R.useContext(ctx)?<div role="dialog">{children}</div>:null,DialogHeader:({children})=><div>{children}</div>,DialogTitle:({children})=><h2>{children}</h2>,DialogDescription:({children})=><p>{children}</p>};
});
vi.mock('@/lib/collection/catalogEnrichment',async(importOriginal)=>{
 const real=await importOriginal();
 return {...real,scanCatalog:mocks.scan,commitCatalogProposal:mocks.commit,saveCatalogCheck:mocks.save};
});
const proposal=(key='blend:a',identity='exact')=>({key,kind:'blend',recordId:key,name:key==='blend:a'?'Haunted Bookshop':'Other blend',identity,signature:'saved',reference:{id:'ref',sourceName:'Maker',sourceUrl:'https://example.com/spec',verifiedAt:'2026-12-31',variant:'Ribbon'},rows:[{key:'blend_type',current:'Virginia',proposed:'Burley'}],observations:[]});
const result=proposals=>({stats:{checked:proposals.length,notFound:0,ambiguous:0,identityMismatch:0,skipped:0,errors:0},proposals,finishedAt:1000});
describe('catalog review workflow',()=>{
 beforeEach(()=>{vi.clearAllMocks();mocks.auth={id:'owner',email:'owner@example.com'};mocks.scan.mockResolvedValue(result([proposal()]));mocks.commit.mockResolvedValue({updated:{id:'a',blend_type:'Burley'},auditSaved:true});});
 afterEach(cleanup);
 it('automatically looks up record identity on Enrich; no extra typing or save until approval',async()=>{
  const onEnriched=vi.fn();
  render(<RecordCatalogReview itemType="blend" record={{id:'a'}} onEnriched={onEnriched}/>);
  fireEvent.click(screen.getByRole('button',{name:'Enrich'}));
  expect(await screen.findByText('Virginia')).toBeTruthy();
  expect(screen.getByText('Burley')).toBeTruthy();
  expect(mocks.scan).toHaveBeenCalledWith(expect.anything(),mocks.auth,expect.objectContaining({target:'a',kinds:['blend']}));
  expect(mocks.commit).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('checkbox',{name:/Blend type/}));
  const apply=screen.getByRole('button',{name:/Apply 1 corrections/});expect(apply.disabled).toBe(true);
  fireEvent.click(screen.getByRole('checkbox',{name:/I reviewed/}));fireEvent.click(apply);
  await waitFor(()=>expect(onEnriched).toHaveBeenCalledWith({id:'a',blend_type:'Burley'}));
  expect(mocks.commit).toHaveBeenCalledWith(expect.anything(),mocks.auth,expect.objectContaining({key:'blend:a'}),expect.objectContaining({keys:['blend_type'],confirmed:true}));
 });
 it('selects all exact matches but never silently selects uncertain variants',async()=>{
  mocks.scan.mockResolvedValue(result([proposal(),proposal('blend:b','confirmVariant')]));
  render(<CollectionCatalogReview/>);
  fireEvent.click(screen.getByRole('button',{name:'Catalog data check'}));
  await screen.findByText('Haunted Bookshop');
  fireEvent.click(screen.getByRole('button',{name:'Select all confirmed matches'}));
  const fields=screen.getAllByRole('checkbox',{name:/Blend type/});
  expect(fields.map(x=>[x.checked,x.disabled])).toEqual([[true,false],[false,true]]);
  expect(mocks.scan.mock.calls[0][2].kinds).toEqual(['pipe','blend','wine']);
  expect(mocks.commit).not.toHaveBeenCalled();
 });
 it('refreshes remaining fields after partial approval without carrying approval forward',async()=>{
  const p=proposal();
  const extra={key:'cut',current:'Flake',proposed:'Ribbon'};
  mocks.scan.mockResolvedValueOnce(result([{...p,rows:[...p.rows,extra]}])).mockResolvedValueOnce(result([{...p,signature:'new',rows:[extra]}]));
  render(<CollectionCatalogReview/>);
  fireEvent.click(screen.getByRole('button',{name:'Catalog data check'}));
  await screen.findByText('Virginia');
  fireEvent.click(screen.getByRole('checkbox',{name:/Blend type/}));
  fireEvent.click(screen.getByRole('checkbox',{name:/I reviewed/}));
  fireEvent.click(screen.getByRole('button',{name:/Apply 1 corrections/}));
  await waitFor(()=>expect(mocks.scan).toHaveBeenCalledTimes(2));
  await waitFor(()=>expect(screen.queryByText('Virginia')).toBeNull());
  expect(screen.getByText('Flake')).toBeTruthy();
  expect(mocks.commit).toHaveBeenCalledTimes(1);
 });
 it('does not claim no changes when a scan is incomplete',async()=>{
  mocks.scan.mockResolvedValue({...result([]),stats:{...result([]).stats,errors:1}});
  render(<CollectionCatalogReview/>);
  fireEvent.click(screen.getByRole('button',{name:'Catalog data check'}));
  await screen.findByRole('alert');
  const {catalogReviewTranslations}=await import('@/components/i18n/locales/catalogReview.jsx');
  expect(screen.queryByText(catalogReviewTranslations.en.catalogReview.noChanges)).toBeNull();
 });
 it('runs weekly checks from collection homes without saving or opening a modal',async()=>{
  render(<CollectionCatalogReview auto/>);
  await waitFor(()=>expect(mocks.scan).toHaveBeenCalledTimes(1));
  await waitFor(()=>expect(mocks.save).toHaveBeenCalledWith(expect.anything(),mocks.auth,expect.objectContaining({pending:1,lastRun:1000}),['pipe','blend','wine']));
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(mocks.commit).not.toHaveBeenCalled();
 });
});
