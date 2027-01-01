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
it('rejects a save response with altered pending identifiers',async()=>{
 const api={auth:{me:async()=>user},entities:{CatalogReviewSnapshot:{create:async draft=>({...draft,id:'s',record_ids:[]})}}};
 await expect(persistCatalogSnapshot(api,user,['pipe'],result)).rejects.toThrow('Snapshot not verified');
});

it('requires platform creator and namespaced owner on every snapshot operation',async()=>{
 const {default:raw}=await import('../../../base44/entities/CatalogReviewSnapshot.jsonc?raw');
 const {rls}=JSON.parse(raw);
 for(const op of ['read','create','update','delete']){
  expect(rls[op]).toEqual({$and:[
   {created_by_id:'{{user.id}}'},
   {created_by:'{{user.email}}'},
   {'data.owner_id':'{{user.id}}'},
  ]});
 }
});
