import {describe,it,expect,vi} from 'vitest';
import {createBeginnerProgressStore,beginnerAccountField} from '../beginnerProgressStore';
import {saveBeginnerProgress} from '../beginnerGuides';
const account={id:'a',email:'a@example.test'},other={id:'b',email:'b@example.test'};
const field=beginnerAccountField('pipekeeper'),otherField=beginnerAccountField('cigarkeeper');
const storage=()=>{const data=new Map();return {getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};};
const state=(completed=[],selected=true)=>JSON.stringify({version:1,selected,completed});
function setup(initial={}){
  let remote={...account,...initial},offline=false,ignore=false;
  const auth={me:vi.fn(async()=>{if(offline)throw Error('unreachable');return {...remote};}),updateMe:vi.fn(async p=>{if(!ignore)remote={...remote,...p};})};
  return {auth,remote:()=>remote,setRemote:v=>remote=v,offline:v=>offline=v,ignore:v=>ignore=v,store:(device=storage(),module='pipekeeper',user=account)=>createBeginnerProgressStore({auth,storage:device,account:user,module})};
}
describe('account checklist synchronization',()=>{
 it('migrates existing device-only progress once and restores it on a new device',async()=>{
  const env=setup(),device=storage();saveBeginnerProgress(device,account,'pipekeeper',{selected:true,completed:['pipe','unknown']});
  const loaded=await env.store(device).load();expect(loaded).toEqual({status:'synced',progress:{selected:true,completed:['pipe']}});
  expect(env.auth.updateMe).toHaveBeenCalledOnce();expect(JSON.parse(env.remote()[field]).completed).toEqual(['pipe']);
  expect(await env.store().load()).toEqual(loaded);
 });
 it('migrates progress keyed by the authenticated account’s former profile ID without confusing the two identities',async()=>{
  const env=setup(),device=storage(),legacy={id:'profile-a'};
  saveBeginnerProgress(device,legacy,'pipekeeper',{selected:true,completed:['pipe']});
  const result=await env.store(device,'pipekeeper',{...account,beginnerLegacyProfileId:legacy.id}).load();
  expect(result).toEqual({status:'synced',progress:{selected:true,completed:['pipe']}});
  expect(JSON.parse(env.remote()[field]).completed).toEqual(['pipe']);
  expect(await env.store(device).load()).toEqual(result);
 });
 it('does not shadow a legacy cache if the profile alias becomes available after the first authenticated read',async()=>{
  const env=setup(),device=storage(),legacy={id:'profile-a'};
  saveBeginnerProgress(device,legacy,'pipekeeper',{selected:true,completed:['pipe']});
  expect((await env.store(device).load()).progress.completed).toEqual([]);
  expect((await env.store(device,'pipekeeper',{...account,beginnerLegacyProfileId:legacy.id}).load()).progress.completed).toEqual(['pipe']);
 });
 it('honors remote reset over an older local cache and preserves other modules',async()=>{
  const env=setup({[field]:state([]),[otherField]:state(['cigar'])}),device=storage();saveBeginnerProgress(device,account,'pipekeeper',{selected:true,completed:['pipe']});
  expect((await env.store(device).load()).progress.completed).toEqual([]);
  await env.store(device).change({kind:'task',id:'preferences',value:true});
  await env.store(device).change({kind:'restart'});
  expect(JSON.parse(env.remote()[field]).completed).toEqual([]);
  expect(JSON.parse(env.remote()[otherField]).completed).toEqual(['cigar']);
 });
 it('replays pending individual task changes against fresh remote state without replacing another device’s progress',async()=>{
  const env=setup({[field]:state(['pipe'])}),device=storage(),s=env.store(device);await s.load();
  env.offline(true);expect((await s.change({kind:'task',id:'preferences',value:true})).status).toBe('local');
  env.offline(false);env.setRemote({...account,[field]:state(['pipe','blend'])});
  const result=await s.load();expect(result.status).toBe('synced');expect(result.progress.completed).toEqual(['pipe','blend','preferences']);
  expect((await env.store().load()).progress.completed).toEqual(result.progress.completed);
 });
 it('never writes to a different authenticated account or claims an unverified save',async()=>{
  const env=setup();env.setRemote(other);
  expect((await env.store().change({kind:'task',id:'pipe',value:true})).status).toBe('local');
  expect(env.auth.updateMe).not.toHaveBeenCalled();
  env.setRemote(account);env.ignore(true);
  expect((await env.store().change({kind:'task',id:'pipe',value:true})).status).toBe('local');
 });
 it('does not overwrite an unknown future remote schema',async()=>{
  const env=setup({[field]:JSON.stringify({version:2,completed:[]})});
  expect((await env.store().load()).status).not.toBe('synced');
  expect(env.auth.updateMe).not.toHaveBeenCalled();
 });
});
