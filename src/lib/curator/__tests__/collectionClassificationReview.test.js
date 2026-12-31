import { describe, it, expect } from 'vitest';
import { collectionClassificationScope, buildCollectionClassificationReview } from '../collectionClassificationReview.js';

describe('collection-wide Curator classification', () => {
  it.each([
    ['Review the specializations across my entire pipe collection', ['pipekeeper']],
    ['Which pipe should I reassign?', ['pipekeeper']],
    ['What is my most redundant pipe?', ['pipekeeper']],
    ['Which of my pipes could be reclassified?', ['pipekeeper']],
    ['Identify overlap in my wine cellar', ['winekeeper']],
    ['Review classification of all cigars and whiskeys', ['cigarkeeper','whiskeykeeper']],
    ['Review redundancy across the collection', []],
    ['Suggest alternative specialization for my Nording', null],
    ['Should I reassign this pipe?', null],
    ['What is the pairing score for these pipes?', null],
    ['Set the specialization of my pipe to Virginia', null],
    ['Print a collection strategy report about overlap', null],
    ['How do I merge duplicate blends?', null],
    ['How do I import and classify cigars?', null],
  ])('routes %s', (text, expected) => expect(collectionClassificationScope(text)).toEqual(expected));

  it('reviews every active pipe and compares a historical proposal without saved scores or mutations', () => {
    const pipes = [
      {id:'a',name:'A',focus:['English'],shape:'Billiard'},
      {id:'b',name:'B',focus:['English'],shape:'Dublin'},
      {id:'c',name:'C',focus:['Flake specialist']},
      {id:'d',name:'D',archived:true},
      {id:'e',name:'E',focus:['English'],ai_excluded:true},
    ];
    const blends = [{id:'v',blend_type:'Virginia'},{id:'e',blend_type:'English'}];
    const logs = ['a','c','e'].flatMap(pipe_id => Array.from({length:5},(_,i)=>({id:pipe_id+i,pipe_id,blend_id:'v'})));
    const context = {pipes,blends,smokingLogs:logs,pairingMatrixPairings:[{score:9.9}]};
    const before = JSON.stringify(context);
    const {content,actions} = buildCollectionClassificationReview(context,['pipekeeper'],{pipekeeper:true});
    expect(content).toContain('4 active pipe records');
    expect(content).toContain('english** (3): A, B, E');
    expect(content).toContain('English 3→2');
    expect(content).toContain('Virginia 0→1');
    expect(content).toContain('Flake specialist');
    expect(content).not.toContain('9.9');
    expect(actions).toHaveLength(2);
    expect(actions[0].defaultSelected).toBe(false);
    expect(actions[0].targets[0]).toMatchObject({recordId:'a',expected:{focus:['English']},patch:{focus:['Virginia']}});
    expect(actions[1].targets[0].patch.focus).toEqual(['Flake specialist', 'Virginia']);
    expect(JSON.stringify(context)).toBe(before);
  });
  it('preserves other labels when comparing a single overlapping label', () => {
    const context = {pipes:[{id:'a',name:'A',focus:['English','custom']},{id:'b',name:'B',focus:['English','Aromatic']}],blends:[{id:'v',blend_type:'Virginia'}],smokingLogs:[{pipe_id:'a',blend_id:'v'}]};
    const result = buildCollectionClassificationReview(context,['pipekeeper'],{pipekeeper:true});
    expect(result.actions[0].targets[0].patch.focus).toEqual(['custom','Virginia']);
    expect(result.actions[0].targets[0].expected.focus).toEqual(['English','custom']);
    expect(result.actions[0].defaultSelected).toBe(false);
    expect(result.content).toContain('English 2→1');
  });
  it('never proposes a conflicting aromatic label or removes an explicit non-aromatic designation', () => {
    const pipes = [{id:'a',name:'A',focus:['Non-Aromatic','English']},{id:'b',name:'B',focus:['Non-Aromatic','English']}];
    const blends = [{id:'ar',blend_type:'Aromatic'},{id:'v',blend_type:'Virginia'}];
    const smokingLogs = [{pipe_id:'a',blend_id:'ar'},{pipe_id:'a',blend_id:'v'}];
    const result = buildCollectionClassificationReview({pipes,blends,smokingLogs},['pipekeeper'],{pipekeeper:true});
    expect(result.actions).toHaveLength(1);
    expect(result.actions[0].targets[0].patch.focus).toEqual(['Non-Aromatic','Virginia']);
    expect(result.content).not.toContain('resulting labels: Non-Aromatic, Aromatic');
  });
  it('does not preselect changes for ambiguous, missing, or scant history', () => {
    const result = buildCollectionClassificationReview({pipes:[{id:'a',name:'A'}],blends:[{id:'b',blend_type:'Virginia'}],smokingLogs:[{pipe_id:'a',blend_id:'b'}]},['pipekeeper'],{pipekeeper:true});
    expect(result.actions).toHaveLength(1);
    expect(result.actions[0].defaultSelected).toBe(false);
    expect(result.content).toContain('No evidence-supported default changes');
    expect(result.content.toLowerCase()).toContain('label-only what-if: virginia 0→1');
    expect(result.content).toContain('not a recommendation');
  });
  it('compares recorded classifications across each enabled module without equating profiles with duplicates', () => {
    const context = {
      cigars:[{id:'c',name:'C',brand:'X',vitola:'Toro',wrapper:'Maduro',strength:'medium'},{id:'d',name:'D',brand:'X',vitola:'Toro',wrapper:'Maduro',strength:'medium'}],
      bottles:[{id:'b',name:'B',type:'Bourbon',region:'Kentucky'}],
      wines:[{id:'w',name:'W',style:'Red',region:'Bordeaux'}],
    };
    const result = buildCollectionClassificationReview(context,[],{cigarkeeper:true,whiskeykeeper:true,winekeeper:true});
    expect(result.content).toContain('C, D');
    expect(result.content).toContain('bourbon: 1');
    expect(result.content).toContain('red: 1');
    expect(result.content).toContain('Matching profiles do not establish duplicate identity');
    expect(result.actions).toEqual([]);
    expect(buildCollectionClassificationReview(context,['winekeeper'],{winekeeper:false}).content).toContain('Not reviewed');
  });
});
