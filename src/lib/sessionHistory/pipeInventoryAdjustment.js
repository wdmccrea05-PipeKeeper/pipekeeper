// Collection accounting only: preserve sealed reserve, distinguish observed
// quantity from an estimate, and reject ambiguous stock rather than inventing it.
const OZ_GRAMS = 28.349523125;
const round = n => Math.round(n*1e6)/1e6;
const known = n => n !== null && n !== undefined && n !== '' && Number.isFinite(Number(n)) && Number(n) >= 0;
const num = n => Number(n);
const EPS = 1e-6;

export function resolveInventoryQuantity(recordedGrams, estimatedOz) {
  if (recordedGrams !== null && recordedGrams !== undefined && String(recordedGrams).trim() !== '') {
    if (!known(recordedGrams)) throw new Error('Invalid recorded quantity');
    return { grams:num(recordedGrams), source:'recorded' };
  }
  return { grams:known(estimatedOz) ? round(num(estimatedOz)*OZ_GRAMS) : 0, source:'estimated' };
}

export function planPipeInventoryAdjustment(stock, entity, grams) {
  if (!known(grams) || !stock?.id) throw new Error('Missing inventory record or amount');
  if (num(grams) === 0) return {before:{},after:{}};
  const before = {}, after = {};
  const change=(field,value)=>{before[field]=num(stock[field]);after[field]=round(Math.max(0,value));};
  if(entity==='TobaccoContainer'){
    if(stock.is_open!==true || !known(stock.quantity_grams) || num(stock.quantity_grams)+EPS<num(grams)) throw new Error('Selected container is closed, quantity is unknown, or recorded stock is insufficient.');
    change('quantity_grams',num(stock.quantity_grams)-num(grams));
    return {before,after};
  }
  if(entity!=='TobaccoBlend') throw new Error('Unsupported inventory type');
  let remaining=num(grams)/OZ_GRAMS;
  // Bulk: require an explicit, internally consistent opened amount.
  if(known(stock.bulk_open)&&known(stock.bulk_total_quantity_oz)&&known(stock.bulk_cellared)){
    const open=num(stock.bulk_open), total=num(stock.bulk_total_quantity_oz), sealed=num(stock.bulk_cellared);
    if(Math.abs(open+sealed-total)<=EPS){
      const deduct=Math.min(open,remaining);
      if(deduct>EPS){change('bulk_open',open-deduct);change('bulk_total_quantity_oz',total-deduct);remaining-=deduct;}
    }
  }
  // For tins/pouches, counts describe packages, not session quantity. Do not
  // round a fraction up to a whole package. Only close out counts when the entire
  // documented opened amount is exhausted; never touch the cellared counts.
  for(const [prefix,plural] of [['tin','tins'],['pouch','pouches']]){
    if(remaining<=EPS)break;
    const openKey=prefix+'_'+plural+'_open', sealedKey=prefix+'_'+plural+'_cellared', countKey=prefix+'_total_'+plural, sizeKey=prefix+'_size_oz', totalKey=prefix+'_total_quantity_oz';
    if(![openKey,sealedKey,countKey,sizeKey,totalKey].every(k=>known(stock[k])))continue;
    const opened=num(stock[openKey]),sealed=num(stock[sealedKey]),count=num(stock[countKey]),size=num(stock[sizeKey]),total=num(stock[totalKey]);
    const available=total-sealed*size;
    if(![opened,sealed,count].every(Number.isInteger)||count!==opened+sealed||size<=0||opened<=0||available<=EPS||available>opened*size+EPS)continue;
    const deduct=Math.min(remaining,available);
    change(totalKey,total-deduct);remaining-=deduct;
    if(available-deduct<=EPS){change(openKey,0);change(countKey,sealed);}
  }
  if(remaining>EPS)throw new Error('Opened inventory is insufficient or incomplete. No stock was changed; review the container or blend balances.');
  return {before,after};
}
export function inventoryFieldsMatch(record, fields){
 return Object.entries(fields||{}).every(([k,v])=>known(record?.[k]) && Math.abs(num(record[k])-v)<EPS);
}
export function parseInventoryReceipt(log){
 try {return JSON.parse(log?.inventory_adjustment_json||'null');}catch{return null;}
}
// SDK writes are not atomic. Save a receipt BEFORE mutating and never retry
// a pending or failed update automatically; read back the changed fields.
export async function applyPipeSessionInventory({log,user,enabled,estimateOz,api,update}){
 if(!log?.id || !user?.email) return {status:'review_required',reason:'Missing saved session or account; no stock adjustment was attempted.'};
 if(!enabled||!log.blend_id)return {status:'not_requested'};
 const quantity=resolveInventoryQuantity(log.recorded_quantity_grams,estimateOz);
 if(quantity.grams===0)return {status:'not_requested'};
 const receipt={version:1,status:'review_required',quantity_grams:quantity.grams,source:quantity.source,
 entity:log.container_id?'TobaccoContainer':'TobaccoBlend',target_id:log.container_id||log.blend_id,blend_id:log.blend_id};
 const saveReceipt=async state=>{await update('SmokingLog',log.id,{inventory_adjustment_json:JSON.stringify(state)},user.email);};
 try{
  const freshLog=await api.SmokingLog.get(log.id);
  if(freshLog?.created_by!==user.email)throw new Error('Session not owned by this account');
  const existing=parseInventoryReceipt(freshLog);
  if(existing) return existing;
  const stock=await api[receipt.entity].get(receipt.target_id);
  const owner=receipt.entity==='TobaccoContainer'?stock?.user_email:stock?.created_by;
  if(owner!==user.email|| (receipt.entity==='TobaccoContainer'&&stock.blend_id!==log.blend_id))throw new Error('Inventory record does not belong to this session');
  const plan=planPipeInventoryAdjustment(stock,receipt.entity,quantity.grams);
  Object.assign(receipt,plan,{status:'pending'});
  await saveReceipt(receipt);
  const persisted=await api.SmokingLog.get(log.id);
  if(parseInventoryReceipt(persisted)?.status!=='pending')throw new Error('Inventory receipt could not be verified');
  const latest=await api[receipt.entity].get(receipt.target_id);
  if(!inventoryFieldsMatch(latest,receipt.before)|| (stock.updated_date&&latest.updated_date!==stock.updated_date))throw new Error('Inventory changed while preparing the adjustment');
  await update(receipt.entity,receipt.target_id,receipt.after,user.email);
  const readback=await api[receipt.entity].get(receipt.target_id);
  if(!inventoryFieldsMatch(readback,receipt.after))throw new Error('Inventory change could not be verified');
  receipt.status='applied';
  receipt.stock_updated_date=readback.updated_date||null;
  await saveReceipt(receipt);
  if(parseInventoryReceipt(await api.SmokingLog.get(log.id))?.status!=='applied')throw new Error('Applied receipt could not be verified');
  return receipt;
 }catch(err){
  receipt.status='review_required';receipt.reason=String(err?.message||'Inventory adjustment could not be verified');
  // Never automatically retry a potentially committed stock write.
  try{ const fresh=await api.SmokingLog.get(log.id);if(fresh?.created_by===user.email)await saveReceipt(receipt);}catch{}
  return receipt;
 }
}
export function inventoryNeedsResolution(log) {
 const receipt=parseInventoryReceipt(log);
 return !!receipt && !['reversed','not_requested','manually_reconciled'].includes(receipt.status);
}
export function inventoryRelevantEdit(log,patch){
 const fields=['pipe_id','blend_id','bowl_variant_id','container_id','recorded_quantity_grams'];
 return fields.some(k=>Object.prototype.hasOwnProperty.call(patch,k)&&String(patch[k]??'')!==String(log[k]??'')) ||
  (patch.bowls_used!=null && Number(patch.bowls_used)!==Number(log.bowls_used??log.bowls_smoked??1));
}
export async function resolveSessionInventory({logId,user,api,update,manual=false}){
 const log=await api.SmokingLog.get(logId);
 if(log?.created_by!==user?.email)throw new Error('Session not owned by this account');
 const receipt=parseInventoryReceipt(log);
 if(!receipt||!inventoryNeedsResolution(log))throw new Error('No unresolved inventory adjustment');
 const persist=async (status,extra={})=>{
  const next={...receipt,...extra,status};
  await update('SmokingLog',logId,{inventory_adjustment_json:JSON.stringify(next)},user.email);
  if(parseInventoryReceipt(await api.SmokingLog.get(logId))?.status!==status)throw new Error('Inventory receipt could not be verified');
  return next;
 };
 if(manual)return persist('manually_reconciled',{resolved_at:new Date().toISOString()});
 if(receipt.status!=='applied')throw new Error('This adjustment requires manual review.');
 const stock=await api[receipt.entity].get(receipt.target_id);
 const owner=receipt.entity==='TobaccoContainer'?stock?.user_email:stock?.created_by;
 if(owner!==user.email || !receipt.before || !receipt.after || !inventoryFieldsMatch(stock,receipt.after) ||
   (receipt.stock_updated_date && stock.updated_date!==receipt.stock_updated_date)) throw new Error('Inventory has changed since this entry. Review the balance manually.');
 await persist('reversal_pending');
 try{
  const latest=await api[receipt.entity].get(receipt.target_id);
  if(!inventoryFieldsMatch(latest,receipt.after)||(stock.updated_date&&latest.updated_date!==stock.updated_date))throw new Error('Inventory changed during review.');
  await update(receipt.entity,receipt.target_id,receipt.before,user.email);
  if(!inventoryFieldsMatch(await api[receipt.entity].get(receipt.target_id),receipt.before))throw new Error('Restoration could not be verified.');
  return await persist('reversed',{resolved_at:new Date().toISOString()});
 }catch(err){
  try{await persist('review_required',{reason:err.message});}catch{}
  throw err;
 }
}
