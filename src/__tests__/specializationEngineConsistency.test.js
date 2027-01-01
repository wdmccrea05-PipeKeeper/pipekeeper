import {it,expect} from 'vitest';
import {computePipeSpecializationCandidates} from '@/lib/curator/specializationEngine';
import {pipeSessionEvidence} from '@/lib/curator/specializationReview';
it('uses the same classification and total session denominator as the review',()=>{
 const blends=[{id:'e',name:'English',blend_type:'English',is_aromatic:true},{id:'a',name:'Aromatic',blend_type:'Aromatic'}];
 const logs=[{pipe_id:'p',blend_id:'e'},{pipe_id:'p',blend_id:'e'},{pipe_id:'p',blend_id:'a'},{pipe_id:'p',blend_id:'missing'}];
 const result=computePipeSpecializationCandidates(logs,blends).p;
 const review=pipeSessionEvidence({id:'p'},logs,blends);
 expect(result.suggestedSpec).toBe(review.dominantFamily);
 expect(result.totalSessions).toBe(review.sessionCount);
 expect(result.dominanceRatio).toBe(0.5);
 expect(result.isAromatic).toBe(false);
});

it('ranks tied historical families consistently regardless of log order',()=>{
 const blends=[{id:'e',blend_type:'English'},{id:'a',blend_type:'Aromatic'}];
 const logs=[{pipe_id:'p',blend_id:'e'},{pipe_id:'p',blend_id:'a'}];
 for(const order of [logs,[...logs].reverse()]){
 expect(computePipeSpecializationCandidates(order,blends).p.suggestedSpec).toBe(pipeSessionEvidence({id:'p'},order,blends).dominantFamily);
 }
});
