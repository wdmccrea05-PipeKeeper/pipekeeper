import {it,expect,vi} from 'vitest';
import {snapshotDraft,persistCatalogSnapshot} from './catalogReviewSnapshot';
const user={id:'u',email:'u@example.com'};
const result={finishedAt:123,stats:{errors:0},proposals:[{kind:'pipe',recordId:'p',rows:[{current:'private',proposed:'value'}],approved:true}]};
it('persists only pending identifiers, not field values or approval',()=>{
 expect(snapshotDraft(user,['pipe'],result)).toEqual({owner_id:'u',scope:'pipe',finished_at:123,record_ids:['pipe:p']});
 expect(()=>snapshotDraft(user,['pipe'],{...result,stats:{errors:1}})).toThrow();
});
it('does not write after an account change',async()=>{
 const create=vi.fn();await expect(persistCatalogSnapshot({auth:{me:async()=>({...user,id:'other'})},entities:{CatalogReviewSnapshot:{create}}},user,['pipe'],result)).rejects.toThrow();expect(create).not.toHaveBeenCalled();
});
