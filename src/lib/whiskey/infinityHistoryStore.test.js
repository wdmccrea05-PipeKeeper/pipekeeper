import {it,expect,vi} from 'vitest';
import {appendInfinityHistory} from './infinityHistoryStore';
const user={id:'u',email:'u@example.com'};
function fixture(){
 const row={id:'x',created_by:user.email,updated_date:'r',components:[{id:'old'}]};
 const entity={filter:vi.fn(async(q,s,l,skip)=>skip?[]:[row]),updateMany:vi.fn(async(q,p)=>{row.components=p.$set.components;return {success:true,updated:1,has_more:false};})};
 return {row,entity,api:{auth:{me:async()=>user},entities:{InfinityBottle:entity}}};
}
it('appends historical evidence without deleting prior entries',async()=>{
 const {api,row,entity}=fixture();await appendInfinityHistory(api,user,'x','r',{name:'Recorded component',volume:'12.5',date:'2026-12-01'});
 expect(row.components[0].id).toBe('old');expect(row.components[1].volume_ml).toBe(12.5);
 expect(entity.updateMany.mock.calls[0][0].updated_date).toBe('r');
});
it('rejects stale revisions and invalid dates before writing',async()=>{
 const {api,entity}=fixture();
 await expect(appendInfinityHistory(api,user,'x','old',{name:'X',volume:10,date:'2026-12-01'})).rejects.toThrow();
 await expect(appendInfinityHistory(api,user,'x','r',{name:'X',volume:10,date:'2026-02-30'})).rejects.toThrow();
 expect(entity.updateMany).not.toHaveBeenCalled();
});

it('rejects missing volume and future dated historical entries before mutation',async()=>{
 const {api,entity}=fixture();
 await expect(appendInfinityHistory(api,user,'x','r',{name:'X',volume:'',date:'2026-12-01'})).rejects.toThrow('Volume is required');
 await expect(appendInfinityHistory(api,user,'x','r',{name:'X',volume:10,date:'2999-01-01'})).rejects.toThrow('future dated');
 expect(entity.updateMany).not.toHaveBeenCalled();
});
