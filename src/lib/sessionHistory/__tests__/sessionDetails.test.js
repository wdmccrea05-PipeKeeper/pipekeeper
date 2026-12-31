import { describe, it, expect } from 'vitest';
import { elapsedSeconds, durationMinutes, pipeSessionDetails, sessionDetailsDraft } from '../sessionDetails';
describe('session journal fields',()=>{
 it('keeps unknown values null rather than fabricating historical measurements',()=>{
  expect(pipeSessionDetails({})).toEqual({duration_minutes:null,session_rating:null,recorded_quantity_grams:null,condition_observation:null,residual_aroma_observation:null,session_location:null});
 });
 it('calculates elapsed from timestamps even if no UI ticks occur',()=>{
  expect(elapsedSeconds({seconds:30,startedAt:1000},91000)).toBe(120);
  expect(durationMinutes({_timer:{seconds:30,startedAt:1000}},91000)).toBe(2);
 });
 it('does not count paused time and preserves manual values',()=>{
  expect(durationMinutes({_timer:{seconds:90,startedAt:null}},999999)).toBe(1.5);
  expect(durationMinutes({duration_minutes:'45.25'})).toBe(45.25);
 });
 it('preserves data in an edited record and supports clearing it',()=>{
  const record={duration_minutes:42,session_rating:3,recorded_quantity_grams:2.7,condition_observation:' dry ',residual_aroma_observation:'none',session_location:'Home'};
  expect(pipeSessionDetails(sessionDetailsDraft(record))).toEqual({...record,condition_observation:'dry'});
  expect(pipeSessionDetails({...sessionDetailsDraft(record),session_rating:''}).session_rating).toBeNull();
 });
 it('rejects unsupported numeric observations',()=>{
  for (const value of [-1,Infinity,'abc',1441]) expect(()=>durationMinutes({duration_minutes:value})).toThrow();
  expect(()=>pipeSessionDetails({session_rating:2.5})).toThrow();
  expect(()=>pipeSessionDetails({recorded_quantity_grams:-1})).toThrow();
 });
});
import { summarizeSessionHistory } from '../sessionDetails';
it('compares only earlier matching known records and never invents durations',()=>{
 const selected={id:'3',moduleType:'pipe',comparisonKey:'pair',date:'2026-12-31',duration:30};
 const row={moduleType:'pipe',comparisonKey:'pair',date:'2026-12-30'};
 expect(summarizeSessionHistory(selected,[{...row,id:'1',duration:20},{...row,id:'2',duration:40},{...row,id:'4',duration:null},{...row,id:'5',comparisonKey:'other',duration:100},{...row,id:'6',date:'2027-01-01',duration:100},selected])).toEqual({count:2,median:30});
});

import { cigarDurationDraft, cigarDurationFields } from '../sessionDetails';
describe('single cigar duration field', () => {
  it('prefers historical actual duration without rewriting unrelated edits', () => {
    const previous = { duration_minutes: 45, duration_actual_minutes: 38 };
    expect(cigarDurationDraft(previous)).toBe('38');
    expect(cigarDurationFields({duration_minutes:'38'}, previous)).toEqual({});
    expect(cigarDurationDraft({duration_minutes:45})).toBe('45');
  });
  it('records stopwatch time consistently', () => {
    expect(cigarDurationFields({_timer:{seconds:180,startedAt:null}})).toEqual({duration_minutes:3,duration_actual_minutes:3});
  });
  it('replaces stale actual time when explicitly editing or clearing the single duration', () => {
    const previous = { duration_minutes: 45, duration_actual_minutes: 38 };
    expect(cigarDurationFields({duration_minutes:'40'}, previous)).toEqual({duration_minutes:40,duration_actual_minutes:null});
    expect(cigarDurationFields({duration_minutes:''},previous)).toEqual({duration_minutes:null,duration_actual_minutes:null});
    expect(cigarDurationFields({duration_minutes:''})).toEqual({});
  });
});

it('uses a valid actual cigar duration before an estimate and does not turn missing time into zero',async()=>{
 const {recordedSessionDuration}=await import('../sessionDetails.js');
 expect(recordedSessionDuration({duration_minutes:60,duration_actual_minutes:48},true)).toBe(48);
 expect(recordedSessionDuration({duration_minutes:60,duration_actual_minutes:null},true)).toBe(60);
 expect(recordedSessionDuration({duration_minutes:60,duration_actual_minutes:-1},true)).toBe(60);
 expect(recordedSessionDuration({duration_minutes:0},true)).toBe(0);
 expect(recordedSessionDuration({duration_minutes:''},true)).toBeNull();
});
