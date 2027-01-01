import {it,expect,vi} from 'vitest';
import {saveReviewedSpecialization} from './specialization';
const account={id:'owner',email:'owner@example.com'};
const pipe={id:'p',created_by_id:'owner',updated_date:'2026-12-31T12:00:00Z',focus:['Virginia']};
function api(saved={success:true,updated:1},record={...pipe,focus:['Burley']}){
 return {auth:{me:vi.fn().mockResolvedValue(account)},entities:{Pipe:{updateMany:vi.fn().mockResolvedValue(saved),get:vi.fn().mockResolvedValue(record)}}};
}
it('only writes the reviewed owned revision and verifies the resulting record',async()=>{
 const client=api();await expect(saveReviewedSpecialization(client,account,pipe,['Burley'])).resolves.toMatchObject({focus:['Burley']});
 expect(client.entities.Pipe.updateMany).toHaveBeenCalledWith({id:'p',updated_date:pipe.updated_date,created_by_id:'owner'},{$set:{focus:['Burley']}});
});
it('rejects a conflicting revision or wrong owner without falling back to an unconditional write',async()=>{
 const client=api({success:true,updated:0});
 await expect(saveReviewedSpecialization(client,account,pipe,['Burley'])).rejects.toThrow('changed');
 expect(client.entities.Pipe.get).not.toHaveBeenCalled();
 const foreign=api();
 await expect(saveReviewedSpecialization(foreign,account,{...pipe,created_by_id:'foreign'},['Burley'])).rejects.toThrow('owner');
 expect(foreign.entities.Pipe.updateMany).not.toHaveBeenCalled();
});
it('fails closed when the persisted focus cannot be verified',async()=>{
 await expect(saveReviewedSpecialization(api(undefined,pipe),account,pipe,['Burley'])).rejects.toThrow('verified');
});
