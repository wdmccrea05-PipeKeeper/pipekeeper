import {it,expect,vi} from 'vitest';
import {encodePrivateLabel,parsePrivateLabel,resolvePrivateLabel,createPrivateLabel,revokePrivateLabel} from './privateLabelReference.js';
const user={id:'u',email:'u@example.com'};
const token='a'.repeat(48);
function fixture(){
 const rows=[];
 const filter=async(q,s,l,skip)=>skip?[]:rows.filter(r=>Object.entries(q).every(([k,v])=>r[k]===v));
 const labels={filter:vi.fn(filter),create:vi.fn(async(d)=>{const row={id:'label',...d};rows.push(row);return row;}),updateMany:vi.fn(async(q,p)=>{const row=rows.find(r=>Object.entries(q).every(([k,v])=>r[k]===v));if(row)Object.assign(row,p.$set);return {success:true,updated:row?1:0,has_more:false};})};
 const pipe={filter:vi.fn(async(q,s,l,skip)=>skip?[]:q.created_by_id==='u'&&q.id==='record'?[{id:'record',created_by_id:'u'}]:[])};
 return {rows,labels,api:{auth:{me:vi.fn(async()=>user)},entities:{PrivateLabel:labels,Pipe:pipe}}};
}
it('accepts only opaque v2 references, never raw IDs or URLs',()=>{
 expect(parsePrivateLabel(encodePrivateLabel(token))).toEqual({token});
 for(const v of ['ck:v1:pipe:record','https://example.com','ck:v2:record','ck:v2:'+token+'x'])expect(parsePrivateLabel(v)).toBeNull();
});
it('creates, resolves and revokes an owner-only reference',async()=>{
 const {api,rows}=fixture();
 const code=await createPrivateLabel(api,user,'pipe','record');
 expect(code).not.toContain('record');
 expect(await resolvePrivateLabel(api,user,code)).toBe('/PipeDetail?id=record');
 await revokePrivateLabel(api,user,code);
 expect(rows[0].is_active).toBe(false);
 await expect(resolvePrivateLabel(api,user,code)).rejects.toThrow('Label unavailable');
});
it('rejects foreign and missing references and refuses creation for unowned records',async()=>{
 const {api,labels}=fixture();
 await expect(resolvePrivateLabel(api,user,encodePrivateLabel(token))).rejects.toThrow('Label unavailable');
 await expect(createPrivateLabel(api,user,'pipe','foreign')).rejects.toThrow();
 expect(labels.create).not.toHaveBeenCalled();
 const code=await createPrivateLabel(api,user,'pipe','record');
 api.auth.me.mockResolvedValue({id:'other',email:'other@example.com'});
 await expect(resolvePrivateLabel(api,user,code)).rejects.toThrow('Label unavailable');
 await expect(revokePrivateLabel(api,user,code)).rejects.toThrow('Label unavailable');
});
it('lists only active references for the selected owned record',async()=>{
 const {api,rows}=fixture();
 const {listPrivateLabels}=await import('./privateLabelReference.js');
 const code=await createPrivateLabel(api,user,'pipe','record');
 expect(await listPrivateLabels(api,user,'pipe','record')).toEqual([{reference:code,created:''}]);
 await revokePrivateLabel(api,user,code);
 expect(await listPrivateLabels(api,user,'pipe','record')).toEqual([]);
});
