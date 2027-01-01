import {describe,it,expect,vi} from 'vitest';
import {storageLocationDraft,createOwnedLocation,assignOwnedLocation} from './storageManagement.js';
const user={id:'u',email:'u@example.com'};
function fixture(){
 const row={id:'p',created_by_id:'u',updated_date:'v1'};
 const location={id:'l',created_by:user.email,module:'pipes'};
 const pipe={filter:vi.fn(async(q,s,l,skip)=>skip?[]:q.created_by_id==='u'?[row]:[]),updateMany:vi.fn(async()=>{row.storage_location_id='l';return {success:true,updated:1,has_more:false};})};
 const storage={filter:vi.fn(async(q,s,l,skip)=>skip?[]:[location]),create:vi.fn(async(d)=>({id:'new',...d}))};
 return {row,location,pipe,storage,api:{auth:{me:vi.fn(async()=>user)},entities:{Pipe:pipe,StorageLocation:storage}}};
}
describe('storage management',()=>{
 it('validates module, name and capacity',()=>{
  expect(storageLocationDraft('whiskey',' Cabinet ','12')).toEqual({name:'Cabinet',module:'whiskey',location_type:'other',capacity_count:12});
  for(const v of ['-1','1.5','0','Infinity'])expect(()=>storageLocationDraft('pipes','Rack',v)).toThrow();
  expect(()=>storageLocationDraft('shared','Rack','')).toThrow();
 });
 it('creates only for the authenticated owner',async()=>{
  const {api,storage}=fixture();
  await createOwnedLocation(api,user,'pipes','Rack','');
  expect(storage.create).toHaveBeenCalledWith({name:'Rack',module:'pipes',location_type:'other',created_by:user.email});
  api.auth.me.mockResolvedValue({id:'other',email:'other@example.com'});
  await expect(createOwnedLocation(api,user,'pipes','Rack','')).rejects.toThrow('Account changed');
  expect(storage.create).toHaveBeenCalledTimes(1);
 });
 it('assigns with revision and ownership conditions',async()=>{
  const {api,pipe}=fixture();
  await assignOwnedLocation(api,user,'pipes','p','l','v1');
  expect(pipe.updateMany).toHaveBeenCalledWith({id:'p',updated_date:'v1',created_by_id:'u'},{$set:{storage_location_id:'l'}});
 });
 it('rejects stale records and incompatible locations before writing',async()=>{
  const {api,pipe,location}=fixture();
  await expect(assignOwnedLocation(api,user,'pipes','p','l','old')).rejects.toThrow('Record changed');
  location.module='wine';
  await expect(assignOwnedLocation(api,user,'pipes','p','l','v1')).rejects.toThrow('Wrong storage module');
  expect(pipe.updateMany).not.toHaveBeenCalled();
 });
});

it('edits only module-specific owned locations using the captured revision',async()=>{
 const {api,storage,location}=fixture();
 const {editOwnedLocation}=await import('./storageManagement.js');
 location.updated_date='v1';location.name='Old';
 storage.updateMany=vi.fn(async()=>{location.name='New';location.capacity_count=5;return {success:true,updated:1,has_more:false};});
 await editOwnedLocation(api,user,'pipes','l','New','5','v1');
 expect(storage.updateMany).toHaveBeenCalledWith({id:'l',created_by:user.email,module:'pipes',updated_date:'v1'},{$set:{name:'New',capacity_count:5}});
 location.module='shared';
 await expect(editOwnedLocation(api,user,'pipes','l','Other','','v1')).rejects.toThrow();
 expect(storage.updateMany).toHaveBeenCalledTimes(1);
});
