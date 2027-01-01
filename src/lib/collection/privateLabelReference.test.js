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

it('lists only active labels joined to owned records across the requested enabled kinds',async()=>{
 const {listOwnedPrivateLabelSheetItems}=await import('./privateLabelReference.js');
 const label=(kind,recordId,t,extra={})=>({id:t,token:t.repeat(48),owner_id:user.id,created_by:user.email,record_kind:kind,record_id:recordId,is_active:true,...extra});
 const rows=[label('pipe','p','a'),label('wine','w','b'),label('wine','foreign','c'),label('wine','deleted','d'),label('wine','w','e',{is_active:false}),label('cigar','c','f'),label('wine','w','9',{owner_id:'other'}),label('pipe','p','0'),label('wine','w','0',{id:'duplicate'})];
 const filter=records=>vi.fn(async(q,s,l,skip)=>skip?[]:records.filter(r=>Object.entries(q).every(([k,v])=>v?.$in?v.$in.includes(r[k]):r[k]===v)));
 const api={auth:{me:vi.fn(async()=>user)},entities:{PrivateLabel:{filter:filter(rows)},Pipe:{filter:filter([{id:'p',created_by_id:user.id,name:'My pipe'}])},Wine:{filter:filter([{id:'w',created_by_id:user.id,name:'My wine'},{id:'foreign',created_by_id:'other',name:'Other wine'}])}}};
 const result=await listOwnedPrivateLabelSheetItems(api,user,['pipe','wine']);
 expect(result.map(({reference,kind,name})=>({reference,kind,name}))).toEqual([{reference:encodePrivateLabel('a'.repeat(48)),kind:'pipe',name:'My pipe'},{reference:encodePrivateLabel('b'.repeat(48)),kind:'wine',name:'My wine'}]);
 expect(api.entities.Wine.filter.mock.calls.flatMap(([q])=>q.id?.$in||[])).not.toContain('c');
 api.auth.me.mockResolvedValue({id:'other',email:'other@example.com'});
 await expect(listOwnedPrivateLabelSheetItems(api,user,['pipe','wine'])).rejects.toThrow();
});

it('requires the platform creator and correctly namespaced custom owner for every label operation',async()=>{
 const {default:raw}=await import('../../../base44/entities/PrivateLabel.jsonc?raw');
 const {rls}=JSON.parse(raw);
 for(const op of ['read','create','update','delete']){
  expect(rls[op]).toEqual({$and:[
   {created_by_id:'{{user.id}}'},
   {created_by:'{{user.email}}'},
   {'data.owner_id':'{{user.id}}'},
  ]});
 }
});
