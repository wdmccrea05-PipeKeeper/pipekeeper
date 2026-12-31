import {describe,it,expect,vi} from 'vitest';
import {planPipeInventoryAdjustment,resolveInventoryQuantity,applyPipeSessionInventory,parseInventoryReceipt,resolveSessionInventory,inventoryRelevantEdit,inventoryNeedsResolution} from '../pipeInventoryAdjustment';
const OZ=28.349523125;
const blend={id:'b',created_by:'owner@test',bulk_open:0,bulk_total_quantity_oz:0,bulk_cellared:0,tin_tins_open:1,tin_tins_cellared:2,tin_total_tins:3,tin_size_oz:2,tin_total_quantity_oz:5};
const user={email:'owner@test'};
const log={id:'s',created_by:user.email,blend_id:'b',recorded_quantity_grams:OZ*.25};
function setup(stock=blend,record=log){
 let records={SmokingLog:{...record},TobaccoBlend:{...stock},TobaccoContainer:{...stock}};
 let api=Object.fromEntries(Object.keys(records).map(k=>[k,{get:vi.fn(async()=>({...records[k]}))}]));
 let update=vi.fn(async(k,id,patch)=>Object.assign(records[k],patch));
 return {records,api,update};
}
describe('pipe collection inventory accounting',()=>{
 it('does not round a fractional package amount up or touch sealed reserve',()=>{
  const p=planPipeInventoryAdjustment(blend,'TobaccoBlend',OZ*.25);
  expect(p.after).toEqual({tin_total_quantity_oz:4.75});
  expect(planPipeInventoryAdjustment(blend,'TobaccoBlend',OZ).after).toEqual({tin_total_quantity_oz:4,tin_tins_open:0,tin_total_tins:2});
  expect(()=>planPipeInventoryAdjustment(blend,'TobaccoBlend',OZ*1.1)).toThrow(/insufficient/i);
 });
 it('rejects closed containers and inconsistent quantities',()=>{
  expect(()=>planPipeInventoryAdjustment({id:'c',quantity_grams:5,is_open:false},'TobaccoContainer',1)).toThrow(/closed/);
  expect(()=>planPipeInventoryAdjustment({...blend,tin_total_quantity_oz:9},'TobaccoBlend',OZ*.25)).toThrow();
  expect(planPipeInventoryAdjustment({id:'c',quantity_grams:5,is_open:true},'TobaccoContainer',1.5).after).toEqual({quantity_grams:3.5});
 });
 it('uses recorded values with explicit zero, otherwise identifies estimates',()=>{
  expect(resolveInventoryQuantity('0',3)).toEqual({grams:0,source:'recorded'});
  expect(resolveInventoryQuantity('',1).source).toBe('estimated');
 });
 it('persists a receipt before deduction, verifies and does not retry',async()=>{
  const {records,api,update}=setup();
  const props={log,user,enabled:true,estimateOz:1,api,update};
  expect((await applyPipeSessionInventory(props)).status).toBe('applied');
  expect(parseInventoryReceipt(records.SmokingLog).after).toEqual({tin_total_quantity_oz:4.75});
  expect(parseInventoryReceipt({inventory_adjustment_json:update.mock.calls[0][2].inventory_adjustment_json}).status).toBe('pending');
  expect(records.TobaccoBlend.tin_total_quantity_oz).toBe(4.75);
  await applyPipeSessionInventory(props);
  expect(update.mock.calls.filter(c=>c[0]==='TobaccoBlend')).toHaveLength(1);
 });
 it('never deducts the aggregate when a container is selected',async()=>{
  const container={id:'c',user_email:user.email,blend_id:'b',is_open:true,quantity_grams:20};
  const entry={...log,container_id:'c'};
  const {api,update,records}=setup(container,entry);
  expect((await applyPipeSessionInventory({log:entry,user,enabled:true,estimateOz:1,api,update})).status).toBe('applied');
  expect(records.TobaccoContainer.quantity_grams).toBeCloseTo(20-log.recorded_quantity_grams,6);
  expect(update.mock.calls.filter(c=>c[0]==='TobaccoBlend')).toHaveLength(0);
 });
 it('rejects another owner, leaves insufficient inventory untouched and flags for review',async()=>{
  for(const stock of [{...blend,created_by:'other'},{...blend,tin_total_quantity_oz:4}]){
   const {api,update,records}=setup(stock);
   expect((await applyPipeSessionInventory({log,user,enabled:true,estimateOz:1,api,update})).status).toBe('review_required');
   expect(update.mock.calls.filter(c=>c[0]==='TobaccoBlend')).toHaveLength(0);
   expect(inventoryNeedsResolution(records.SmokingLog)).toBe(true);
  }
 });
 it('restores an unchanged balance but refuses to undo a changed balance',async()=>{
  const {api,update,records}=setup();
  await applyPipeSessionInventory({log,user,enabled:true,estimateOz:1,api,update});
  expect(inventoryRelevantEdit(log,{duration_minutes:40})).toBe(false);
  expect(inventoryRelevantEdit(log,{blend_id:'other'})).toBe(true);
  records.TobaccoBlend.tin_total_quantity_oz=4.5;
  await expect(resolveSessionInventory({logId:'s',user,api,update})).rejects.toThrow(/changed/);
  records.TobaccoBlend.tin_total_quantity_oz=4.75;
  expect((await resolveSessionInventory({logId:'s',user,api,update})).status).toBe('reversed');
  expect(records.TobaccoBlend.tin_total_quantity_oz).toBe(5);
  expect(inventoryNeedsResolution(records.SmokingLog)).toBe(false);
 });
 it('acknowledges manual reconciliation without changing stock',async()=>{
  const {api,update,records}=setup();
  await applyPipeSessionInventory({log,user,enabled:true,estimateOz:1,api,update});
  await resolveSessionInventory({logId:'s',user,api,update,manual:true});
  expect(records.TobaccoBlend.tin_total_quantity_oz).toBe(4.75);
  expect(parseInventoryReceipt(records.SmokingLog).status).toBe('manually_reconciled');
 });
});
import {calculateOpenOzFromBlend} from '@/components/utils/tobaccoQuantityHelpers';
import {reconcileBlendQuantities} from '@/lib/collection/cellar';
it('reports remaining opened package weight and does not flag a valid partial tin as a discrepancy',()=>{
 const record={...blend,tin_total_quantity_oz:4.75};
 expect(calculateOpenOzFromBlend(record)).toBe(.75);
 expect(reconcileBlendQuantities(record).ok).toBe(true);
 expect(reconcileBlendQuantities({...record,tin_total_quantity_oz:9}).ok).toBe(false);
});
