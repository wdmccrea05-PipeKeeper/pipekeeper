import {describe,it,expect} from 'vitest';
import {timerDraftKey,readTimerDraft,writeTimerDraft,clearTimerDraft,newTimer} from '../timerDraft';
function createStorage(){const data=new Map();return {getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)}}
describe('timer recovery',()=>{
 it('separates users and modules',()=>{
  const storage=createStorage(), key=timerDraftKey({id:'a'},'pipe'), timer=newTimer(1000);
  writeTimerDraft(key,timer,storage,1000);
  expect(readTimerDraft(key,storage,2000)?.id).toBe(timer.id);
  expect(readTimerDraft(timerDraftKey({id:'b'},'pipe'),storage,2000)).toBeNull();
  expect(readTimerDraft(timerDraftKey({id:'a'},'cigar'),storage,2000)).toBeNull();
 });
 it('never clears a different draft and expires stale or invalid data',()=>{
  const storage=createStorage(), key=timerDraftKey({id:'a'},'pipe'), timer=newTimer(1000);
  writeTimerDraft(key,timer,storage,1000);
  clearTimerDraft(key,'other',storage);
  expect(readTimerDraft(key,storage,2000)).not.toBeNull();
  expect(readTimerDraft(key,storage,86402000)).toBeNull();
  clearTimerDraft(key,timer.id,storage);
  expect(readTimerDraft(key,storage,2000)).toBeNull();
 });
});
