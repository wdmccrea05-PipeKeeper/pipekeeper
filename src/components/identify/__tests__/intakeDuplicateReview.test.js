import {it,expect} from 'vitest';
import {reviewIntakeDuplicates} from '../intakeDuplicateReview';
it('distinguishes wine vintages and does not declare identical bottles duplicates',()=>{
 const rows=[{id:'a',name:'Wine',producer:'Maker',vintage:2020},{id:'b',name:'Wine',producer:'Maker',vintage:2021}];
 expect(reviewIntakeDuplicates('wine',{name:' wine ',producer:'Maker',vintage:2020},rows).map(r=>r.status)).toEqual(['possibleDuplicate','differentVariant']);
});
it('preserves decimal distinctions and missing evidence',()=>{
 const rows=[{id:'a',name:'Cigar',length_inches:5.5},{id:'b',name:'Cigar',length_inches:5.6},{id:'c',name:'Cigar'}];
 expect(reviewIntakeDuplicates('cigar',{name:'Cigar',length_inches:5.5},rows).map(r=>r.status)).toEqual(['possibleDuplicate','differentVariant','insufficientEvidence']);
});
it('treats equivalent decimal dimensions as matching evidence',()=>{
 const result=reviewIntakeDuplicates('cigar',{name:'Test',length_inches:'5.50'},[{id:'a',name:'Test',length_inches:5.5}]);
 expect(result[0].status).toBe('possibleDuplicate');
 expect(result[0].matchingFields).toContain('length_inches');
});
