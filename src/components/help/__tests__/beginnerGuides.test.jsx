import React from 'react';
import {describe,it,expect,vi,beforeEach} from 'vitest';
import {render,screen,fireEvent} from '@testing-library/react';
import {MemoryRouter} from 'react-router-dom';
import {BEGINNER_GUIDES,BEGINNER_ARTICLES,FEATURE_GUIDE_ARTICLES,beginnerModules,beginnerRoute,readBeginnerProgress,saveBeginnerProgress} from '../beginnerGuides';
import {HELP_ARTICLES,searchHelpArticles,getArticleById} from '../documentationRegistry';
import BeginnerGuide from '../BeginnerGuide';
import BeginnerOnboardingChoice from '../BeginnerOnboardingChoice';
vi.mock('@/components/i18n/safeTranslation',()=>({useTranslation:()=>({t:(_k,f)=>f})}));
const owner={id:'owner'},other={id:'other'};
beforeEach(()=>localStorage.clear());
describe('module-specific beginner guides',()=>{
 it('maps only enabled modules to the correct guide and distinct route',()=>{
  expect(beginnerModules({pipekeeper:true,whiskeykeeper:false,cigarkeeper:true})).toEqual(['pipekeeper','cigarkeeper']);
  expect(beginnerModules({winekeeper:true})).toEqual(['winekeeper']);
  expect(beginnerRoute('cigarkeeper')).toBe('/HelpCenter?beginner=cigarkeeper');
  expect(beginnerRoute('unknown')).toBe('/HelpCenter');
  expect(Object.values(BEGINNER_GUIDES).every(g=>g.tasks.length>=5&&g.sources.every(s=>s.url.startsWith('https://')))).toBe(true);
 });
 it('scopes progress to account and module and disregards unknown or repeated task IDs',()=>{
  saveBeginnerProgress(localStorage,owner,'pipekeeper',{selected:true,completed:['pipe','pipe','cigar','preferences']});
  expect(readBeginnerProgress(localStorage,owner,'pipekeeper')).toEqual({selected:true,completed:['pipe','preferences']});
  expect(readBeginnerProgress(localStorage,other,'pipekeeper').completed).toEqual([]);
  expect(readBeginnerProgress(localStorage,owner,'cigarkeeper').completed).toEqual([]);
  expect(saveBeginnerProgress(localStorage,null,'pipekeeper',{selected:true,completed:[]})).toBe(false);
 });
 it('marks and restarts the checklist without mutating any other account/module data',()=>{
  saveBeginnerProgress(localStorage,other,'pipekeeper',{completed:['pipe']});
  render(<MemoryRouter><BeginnerGuide module="pipekeeper" account={owner}/></MemoryRouter>);
  const box=screen.getByRole('checkbox',{name:/Catalog a pipe/});
  fireEvent.click(box);expect(box.checked).toBe(true);
  expect(readBeginnerProgress(localStorage,owner,'pipekeeper').completed).toContain('pipe');
  fireEvent.click(screen.getByRole('button',{name:'Restart checklist'}));
  expect(box.checked).toBe(false);
  expect(readBeginnerProgress(localStorage,other,'pipekeeper').completed).toEqual(['pipe']);
 });
 it('onboards only the selected modules, with independent opt-in and skip',()=>{
  const next=vi.fn();
  const {unmount}=render(<BeginnerOnboardingChoice account={owner} modules={['cigarkeeper','winekeeper']} onContinue={next}/>);
  expect(screen.queryByText('For New Pipe Smokers')).toBeNull();
  fireEvent.click(screen.getByRole('checkbox',{name:/For New Cigar Smokers/}));
  expect(screen.getByText('Learn the session journal and stopwatch')).toBeTruthy();
  fireEvent.click(screen.getByRole('button',{name:'Continue'}));
  expect(next).toHaveBeenCalledTimes(1);
  expect(readBeginnerProgress(localStorage,owner,'cigarkeeper').selected).toBe(true);
  expect(readBeginnerProgress(localStorage,owner,'winekeeper').selected).toBe(false);
  unmount();
  render(<BeginnerOnboardingChoice account={owner} modules={['cigarkeeper']} onContinue={next}/>);
  fireEvent.click(screen.getByRole('button',{name:'Skip beginner guides'}));
  expect(readBeginnerProgress(localStorage,owner,'cigarkeeper').selected).toBe(false);
 });
 it('indexes canonical, unique beginner and new functionality articles',()=>{
  const ids=HELP_ARTICLES.map(a=>a.id);expect(new Set(ids).size).toBe(ids.length);
  for(const a of [...BEGINNER_ARTICLES,...FEATURE_GUIDE_ARTICLES])expect(getArticleById(a.id)).toEqual(a);
  expect(searchHelpArticles('new pipe smoker')[0].id).toBe('beginner-pipekeeper');
  expect(searchHelpArticles('new cigar smoker')[0].id).toBe('beginner-cigarkeeper');
  expect(searchHelpArticles('cigar stopwatch')[0].id).toBe('cigar-stopwatch');
  expect(searchHelpArticles('collection balancing')[0].id).toBe('collection-balancing');
  expect(searchHelpArticles('whiskey basics')[0].id).toBe('beginner-whiskeykeeper');
  expect(searchHelpArticles('wine basics')[0].id).toBe('beginner-winekeeper');
 });
});
