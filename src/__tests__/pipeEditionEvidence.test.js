import {describe,it,expect} from 'vitest';
import {pipeEditionEvidence} from '@/lib/valuation/pipeEditionEvidence';
import {buildValuationSnapshot} from '@/components/valuation/valueEngine';
import {computePipeDifficulty} from '@/lib/valuation/replacementDifficulty';
import {buildValuationRecord} from '@/lib/valuation/valuationEngine';
const pipe={id:'a',name:'Brigham Pipe of the Year',maker:'Brigham',bowl_material:'Briar',estimated_value:338,production_type:'factory'};
describe('limited edition pipe appraisal',()=>{
 it('reads recorded numbered production separately from factory type',()=>{
   const p={...pipe,notes:'Limited to 125 numbered pieces worldwide.'};
   expect(pipeEditionEvidence(p)).toMatchObject({limited:true,count:125,difficulty:'hard'});
   expect(buildValuationSnapshot(p,'pipekeeper')).toMatchObject({rarityScore:78,replacementDifficulty:'hard',holdRecommendation:'preserve'});
   expect(computePipeDifficulty(p).label).toBe('Hard');
   expect(buildValuationRecord(p,'pipe').strategy.recommendation).toBe('Hold');
 });
 it('uses structured count, not serial number or maker activity',()=>{
   expect(pipeEditionEvidence({...pipe,edition_size:25,notes:'Serial 9 of 125'})).toMatchObject({count:25,difficulty:'very_hard'});
   expect(pipeEditionEvidence({...pipe,notes:'Serial 125'}).limited).toBe(false);
   expect(buildValuationSnapshot(pipe,'pipekeeper').holdRecommendation).toBe('use');
 });
 it('recognizes legacy explicit limited flag without guessing quantity or value',()=>{
   const p={...pipe,limited_run:true};
   expect(pipeEditionEvidence(p)).toMatchObject({limited:true,count:null,difficulty:'hard'});
   expect(buildValuationSnapshot(p,'pipekeeper')).toMatchObject({currentValue:338,holdRecommendation:'preserve'});
 });
});
