import {it,expect} from 'vitest';
import {classifyCatalogAuditRecovery as classify} from './catalogAuditRecovery';
const intent={id:'i',recordId:'r',ownerId:'u',patch:{maker:'A'},savedRevision:'2'};
const row={id:'r',created_by_id:'u',updated_date:'2',maker:'A'};
it('requires explicit recovery review even when saved evidence matches',()=>{
 expect(classify(intent,row,[])).toBe('reviewRequired');
 expect(classify(intent,{...row,updated_date:'3'},[])).toBe('unverified');
 expect(classify(intent,{...row,created_by_id:'other'},[])).toBe('unverified');
});
it('recognizes existing audit evidence and refuses ambiguous duplicates',()=>{
 const event={record_id:'r',recovery_id:'i'};
 expect(classify(intent,row,[event])).toBe('alreadyRecorded');
 expect(classify(intent,row,[event,event])).toBe('conflict');
 expect(classify(intent,row,null)).toBe('unverified');
});
