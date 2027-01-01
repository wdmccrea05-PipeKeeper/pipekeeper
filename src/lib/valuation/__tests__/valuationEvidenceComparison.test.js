import {it,expect} from 'vitest';
import {compareValuationEvidence} from '../valuationEvidenceComparison';
const base={recordId:'x',recordEntity:'Pipe',kind:'appraisal',currency:'USD'};
it('compares only the same record, evidence kind and original currency',()=>{
 const rows=[{...base,id:'a',amount:100,valuationDate:'2025-01-01'},{...base,id:'b',amount:125,valuationDate:'2026-01-01'},{...base,id:'c',kind:'user_estimate',amount:500,valuationDate:'2026-02-01'},{...base,id:'d',currency:'EUR',amount:200,valuationDate:'2026-02-01'}];
 const result=compareValuationEvidence(rows);expect(result.size).toBe(1);expect(result.get('b').percent).toBe(25);
});
it('does not calculate percentage from zero or compare same-day entries',()=>{
 const rows=[{...base,id:'a',amount:0,valuationDate:'2025-01-01'},{...base,id:'b',amount:50,valuationDate:'2026-01-01'},{...base,id:'c',amount:60,valuationDate:'2026-01-01'}];
 const result=compareValuationEvidence(rows);expect(result.has('b')).toBe(false);expect(result.has('c')).toBe(false);
 const unambiguous=compareValuationEvidence(rows.slice(0,2));expect(unambiguous.get('b').percent).toBeNull();expect(unambiguous.get('b').difference).toBe(50);
});
it('does not mix AI estimates and independent evidence or different methodologies',()=>{
 const rows=[{...base,id:'a',amount:100,valuationDate:'2025-01-01',sourceType:'manual',methodology:'replacement'},{...base,id:'b',amount:125,valuationDate:'2026-01-01',sourceType:'ai_estimate',methodology:'replacement'},{...base,id:'c',amount:130,valuationDate:'2026-02-01',sourceType:'manual',methodology:'market'}];
 expect(compareValuationEvidence(rows).size).toBe(0);
});
it('does not choose an arbitrary prior value from conflicting same-day evidence',()=>{
 const base={recordId:'p',recordEntity:'Pipe',kind:'appraisal',currency:'USD'};
 const result=compareValuationEvidence([{...base,id:'a',amount:100,valuationDate:'2026-01-01'},{...base,id:'b',amount:200,valuationDate:'2026-01-01'},{...base,id:'c',amount:300,valuationDate:'2026-02-01'}]);
 expect(result.has('c')).toBe(false);
});
