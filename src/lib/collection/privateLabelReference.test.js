import {it,expect,vi} from 'vitest';
import {encodePrivateLabel,parsePrivateLabel,resolvePrivateLabel} from './privateLabelReference.js';
const user={id:'u',email:'u@example.com'};
it('encodes only a versioned locator and rejects arbitrary URLs and unknown types',()=>{
 expect(encodePrivateLabel('pipe','abc-123')).toBe('ck:v1:pipe:abc-123');
 expect(parsePrivateLabel('ck:v1:pipe:abc-123')).toEqual({kind:'pipe',id:'abc-123'});
 for(const input of ['https://example.com','ck:v1:__proto__:a','ck:v1:pipe:../a','ck:v2:pipe:a'])expect(parsePrivateLabel(input)).toBeNull();
});
it('resolves only owned records for the current authenticated account',async()=>{
 const filter=vi.fn(async(q,s,l,skip)=>skip?[]:q.created_by_id==='u'?[{id:'a',created_by_id:'u'}]:[]);
 const api={auth:{me:vi.fn(async()=>user)},entities:{Pipe:{filter}}};
 expect(await resolvePrivateLabel(api,user,'ck:v1:pipe:a')).toBe('/PipeDetail?id=a');
 api.auth.me.mockResolvedValue({id:'other',email:'other@example.com'});
 await expect(resolvePrivateLabel(api,user,'ck:v1:pipe:a')).rejects.toThrow('Label unavailable');
});
it('does not resolve missing or foreign records or disclose their existence',async()=>{
 const api={auth:{me:vi.fn(async()=>user)},entities:{Pipe:{filter:vi.fn(async()=>[])}}};
 await expect(resolvePrivateLabel(api,user,'ck:v1:pipe:a')).rejects.toThrow('Label unavailable');
 api.entities.Pipe.filter.mockResolvedValue([{id:'a',created_by_id:'other'}]);
 await expect(resolvePrivateLabel(api,user,'ck:v1:pipe:a')).rejects.toThrow('Label unavailable');
});
