// @vitest-environment node
import {describe, expect, it, vi} from 'vitest';
import { usageReportRange, readUsageReportLogs, usageReportRow } from '../../base44/shared/usageReportData.ts';

const user={id:'user-a',email:'owner@example.test'};
const range=usageReportRange('2027-01-01','2027-01-01');
const record=(id,extra={})=>({id,created_by_id:user.id,created_by:user.email,date:'2027-01-01T23:59:59.999Z',...extra});
function api(rows,max=50){
  return {filter:vi.fn(async(filter,sort,limit,skip)=>
    rows.filter(row=>Object.entries(filter).every(([k,v])=>row[k]===v)).sort((a,b)=>a.id.localeCompare(b.id)).slice(skip,skip+Math.min(limit,max)))};
}
describe('usage report dates, ownership and complete pagination',()=>{
  it.each([['2027-02-30','2027-03-01'],['2027-01-02','2027-01-01'],['2027-01-01T00:00:00Z','2027-01-01'],[null,'2027-01-01']])('rejects invalid or reversed date range %j %j',(a,b)=>expect(usageReportRange(a,b)).toBeNull());
  it('includes all of the final UTC day and rejects following midnight',()=>{
    expect(range).toEqual({from:Date.parse('2027-01-01T00:00:00Z'),before:Date.parse('2027-01-02T00:00:00Z')});
  });
  it('returns complete 500+ session history, deduplicates and safely merges legacy ownership',async()=>{
    const rows=Array.from({length:551},(_,i)=>record('owned-'+String(i).padStart(3,'0')));
    rows.push(record('legacy',{created_by_id:undefined}),record('old-email',{created_by:'earlier@example.test'}),record('foreign',{created_by_id:'other'}),record('next-day',{date:'2027-01-02T00:00:00Z'}),record('previous-day',{date:'2026-12-31T23:59:59.999Z'}));
    const entity=api(rows);
    const result=await readUsageReportLogs(entity,user,range);
    expect(result).toHaveLength(553);
    expect(new Set(result.map(x=>x.id)).size).toBe(553);
    expect(result.map(x=>x.id)).toContain('legacy');
    expect(result.map(x=>x.id)).toContain('old-email');
    expect(result.map(x=>x.id)).not.toContain('foreign');
    expect(result.map(x=>x.id)).not.toContain('next-day');
    expect(entity.filter.mock.calls.some(c=>c[3]>=550)).toBe(true);
  });
  it('fails closed on cross-owner or non-array result',async()=>{
    await expect(readUsageReportLogs({filter:async()=>[record('foreign',{created_by_id:'other'})]},user,range)).rejects.toThrow('different owner');
    await expect(readUsageReportLogs({filter:async()=>({data:[]})},user,range)).rejects.toThrow('Invalid report history page');
  });
  it('rejects repeated pages or an incomplete traversal at the safe page cap',async()=>{
    await expect(readUsageReportLogs({filter:async()=>[record('same')]},user,range)).rejects.toThrow('repeated');
    await expect(readUsageReportLogs(api([record('1'),record('2')]),user,range,1,1)).rejects.toThrow('safe page limit');
  });
  it('keeps zero-valued data and external record details in the same projection',()=>{
    expect(usageReportRow(record('external',{external_pipe_name:'External Pipe',external_blend_name:'External Blend',bowls_used:0,duration_minutes:0,session_rating:0,recorded_quantity_grams:0,notes:'Complete note',condition_observation:'Observed',residual_aroma_observation:'Recorded',session_location:'Home'}))).toMatchObject({Date:'2027-01-01',Pipe:'External Pipe',Tobacco:'External Blend',Bowls:0,'Duration (min)':0,'Session rating':0,'Recorded quantity (g)':0,Notes:'Complete note',Condition:'Observed','Residual aroma':'Recorded',Location:'Home'});
  });
});
