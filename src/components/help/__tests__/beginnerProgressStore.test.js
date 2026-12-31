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

describe('append-only cross-device checklist operations',()=>{
 const device=()=>{const data=new Map();return {get length(){return data.size},key:i=>[...data.keys()][i],getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};};
 function journal(initial={}){
   const rows=[];let seq=0,offline=false,loseResponse=false;
   const entity={filter:vi.fn(async(query,sort,limit,skip)=>{if(offline)throw Error('offline');return rows.filter(r=>r.module===query.module&&r.created_by_id===query.created_by_id).slice(skip,skip+limit);}),create:vi.fn(async row=>{if(offline)throw Error('offline');const id=String(++seq).padStart(6,'0');rows.push({...row,id,created_by_id:account.id,created_date:'2026-12-31T00:00:'+id.slice(-2)+'Z'});if(loseResponse){loseResponse=false;throw Error('lost response');}})};
   const auth={me:async()=>({...account,...initial})};
   return {rows,offline:v=>offline=v,lose:()=>loseResponse=true,store:(storage=device(),module='pipekeeper')=>createBeginnerProgressStore({auth,entity,storage,account,module})};
 }
 it('merges concurrent changes from two devices without overwriting either',async()=>{
   const j=journal(),a=j.store(),b=j.store();
   await Promise.all([a.change({kind:'task',id:'pipe',value:true}),b.change({kind:'task',id:'blend',value:true})]);
   expect((await j.store().load()).progress.completed.sort()).toEqual(['blend','pipe']);
 });
 it('keeps legacy snapshot, replays an offline operation once, and never resurrects items after restart',async()=>{
   const j=journal({[field]:state(['pipe'])}),a=j.store(),b=j.store();
   await a.load();j.offline(true);expect((await a.change({kind:'task',id:'blend',value:true})).status).toBe('local');
   j.offline(false);await b.change({kind:'task',id:'preferences',value:true});
   expect((await a.load()).progress.completed.sort()).toEqual(['blend','pipe','preferences']);
   j.lose();expect((await a.change({kind:'task',id:'history',value:true})).status).toBe('local');
   expect((await a.load()).status).toBe('synced');expect(j.rows.filter(r=>r.task_id==='history')).toHaveLength(1);
   await b.change({kind:'restart'});expect((await a.load()).progress.completed).toEqual([]);
   expect((await j.store(device(),'cigarkeeper').load()).progress.completed).toEqual([]);
 });
});
