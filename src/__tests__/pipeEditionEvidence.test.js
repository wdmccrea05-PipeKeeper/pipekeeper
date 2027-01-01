import {describe,it,expect} from 'vitest';
import {pipeEditionEvidence,validatePipeEdition} from '@/lib/valuation/pipeEditionEvidence';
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

it('recognizes numbered editions and unique commissions without changing documented value',()=>{
 const limited={...pipe,...validatePipeEdition('16','125')};
 expect(pipeEditionEvidence(limited)).toMatchObject({number:16,count:125,designation:'16 of 125',rarityFloor:78});
 const unique={...pipe,...validatePipeEdition('','',true),one_of_a_kind:true};
 expect(pipeEditionEvidence(unique)).toMatchObject({number:1,count:1,designation:'1 of 1',rarityFloor:100,difficulty:'very_hard'});
 expect(buildValuationSnapshot(unique,'pipekeeper').currentValue).toBe(338);
 expect(()=>validatePipeEdition('126','125')).toThrow();
 expect(()=>validatePipeEdition('1','125',true)).toThrow();
});

it('does not allow an easy replacement override to erase documented scarcity',()=>{
 const limited={...pipe,edition_number:16,edition_size:125,replacement_difficulty_override:'easy'};
 expect(buildValuationSnapshot(limited,'pipekeeper').replacementDifficulty).toBe('hard');
 expect(computePipeDifficulty({...limited,replacement_difficulty_override:10}).label).toBe('Hard');
 const unique={...limited,edition_number:1,edition_size:1,one_of_a_kind:true};
 expect(buildValuationSnapshot(unique,'pipekeeper').replacementDifficulty).toBe('very_hard');
 expect(computePipeDifficulty(unique).score).toBe(100);
 expect(buildValuationSnapshot({...limited,replacement_difficulty_override:null,maker_status:'retired'},'pipekeeper').replacementDifficulty).toBe('very_hard');
});

it('honors explicit standard classification over legacy flags and notes',()=>{
 const p={...pipe,production_classification:'standard',is_one_of_a_kind:true,limited_run:true,notes:'Limited to 125 pieces'};
 expect(pipeEditionEvidence(p).limited).toBe(false);
 expect(buildValuationSnapshot(p,'pipekeeper').replacementDifficulty).not.toBe('very_hard');
 expect(computePipeDifficulty(p).score).toBeLessThan(65);
 expect(pipeEditionEvidence({...p,production_classification:'unique'}).designation).toBe('1 of 1');
 expect(pipeEditionEvidence({...pipe,edition_size:true}).limited).toBe(false);
});

it('uses an explicit unknown instead of assuming an unclassified pipe is replaceable',()=>{
 expect(computePipeDifficulty({name:'Unclassified pipe'})).toMatchObject({score:null,label:'Unknown'});
 expect(computePipeDifficulty({name:'Unclassified pipe',maker:'Unverified maker'})).toMatchObject({score:null,label:'Unknown'});
 expect(computePipeDifficulty({name:'Standard pipe',production_classification:'standard'})).toMatchObject({score:20,label:'Easy'});
 expect(computePipeDifficulty({production_classification:'unique'})).toMatchObject({score:100,label:'Irreplaceable'});
});
it('honors ordinal owner overrides without letting them override scarcity',()=>{
 expect(computePipeDifficulty({replacement_difficulty_override:'hard'})).toMatchObject({score:65,label:'Hard'});
 expect(computePipeDifficulty({production_classification:'limited',edition_size:125,replacement_difficulty_override:'very_easy'})).toMatchObject({score:65,label:'Hard'});
 expect(computePipeDifficulty({production_classification:'unique',replacement_difficulty_override:'easy'})).toMatchObject({score:100,label:'Irreplaceable'});
 expect(computePipeDifficulty({replacement_difficulty_override:'invalid'})).toMatchObject({score:null,label:'Unknown'});
});
