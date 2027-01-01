import { pipeEditionEvidence } from '../valuation/pipeEditionEvidence';
import {prepareCatalogAudit,advanceCatalogAudit} from './catalogAuditIntent';
// Catalog-only review for owned records. No paid research, inference, or writes during scans.
import { lookupCommercialReferenceName, schemaSafeModelFields } from '@/components/identify/referenceLookup';
import { compareReference, initialReferenceQuery, referenceReviewKey } from './referenceComparison';
import { isOwnedStorageRecord, readOwnedStorageRecords, requireOwnedStorageRecord } from './storageScope';
import { isInactiveRecord } from './itemRecord';

export const CATALOG_KINDS = {
  pipe: { entity: 'Pipe', module: 'pipekeeper', maker: 'maker' },
  blend: { entity: 'TobaccoBlend', module: 'pipekeeper', maker: 'manufacturer' },
  bottle: { entity: 'Bottle', module: 'whiskeykeeper', maker: 'distillery' },
  cigar: { entity: 'Cigar', module: 'cigarkeeper', maker: 'brand' },
  wine: { entity: 'Wine', module: 'winekeeper', maker: 'producer' },
};
const WRITE_FIELDS = {
  pipe: {shape:'shape', bowl_style:'bowlStyle', shank_shape:'shankShape', bend:'bend', size_class:'sizeClass', bowl_material:'bowl_material', stem_material:'stem_material', finish:'finish', country_of_origin:'country_of_origin', production_count:'edition_size'},
  blend: {blend_type:'blend_type', tobacco_components:'tobacco_components', cut:'cut', strength:'strength', production_status:'production_status'},
  bottle: {type:'type', region:'region', country:'country'},
  cigar: {wrapper:'wrapper', binder:'binder', filler:'filler', country_of_origin:'country_of_origin', factory:'factory', production_status:'production_status', release_type:'release_type'},
  wine: {varietal:'varietal', region:'region', appellation:'appellation', style:'style'},
};
const email = value => String(value || '').trim().toLowerCase();
const sameAccount = (a,b) => Boolean(a?.id && b?.id && a.id === b.id && email(a.email) && email(a.email) === email(b.email));
const hasPublicName = s => typeof s === 'string' && s.trim().length > 0 && !/[\x00-\x1f\x7f@]/.test(s) && !/(?:https?:\/\/|www\.)/i.test(s);
const lookup = (query, kind) => lookupCommercialReferenceName(query, kind, {strict:true, timeoutMs:6500});
const queryFor = (kind, record) => {
  const cfg = CATALOG_KINDS[kind];
  if (!cfg || !hasPublicName(record?.name) || !hasPublicName(record?.[cfg.maker]) || isInactiveRecord(record)) return null;
  if (kind === 'blend' && record.is_custom_blend) return null;
  if (kind === 'bottle' && (record.bottle_type === 'wine' || /\binfinity\b/i.test(record.name))) return null;
  const query = initialReferenceQuery(kind, record);
  return query.length >= 3 && query.length <= 160 ? query : null;
};

const norm=v=>String(v??'').normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
// An exact name is not enough for bulk approval when a catalogue variant
// contains independent size, edition or proof information.
function bulkIdentity(kind,record,c) {
  const d=c.match.documented||c.match.raw||{};
  const agrees=(key,stored=key)=>norm(record[stored])&&norm(record[stored])===norm(d[key]);
  // Numeric variant evidence must preserve decimal points and signs; text
  // normalization would incorrectly equate e.g. 5.5 and 5-5.
  const numeric=value=>typeof value==='number'&&Number.isFinite(value)?value:typeof value==='string'&&/^\d+(?:\.\d+)?$/.test(value.trim())?Number(value):null;
  const agreesNumber=key=>numeric(record[key])!==null&&numeric(record[key])===numeric(d[key]);
  if(kind==='blend' && agrees('cut') && norm(c.match.reference.variant)===norm(d.cut))return 'exact';
  if(kind==='wine')return agrees('vintage')?'exact':'confirmVariant';
  if(kind==='bottle' && c.match.reference.variant)return agreesNumber('abv')?'exact':'confirmVariant';
  if(kind==='cigar' && c.match.reference.variant)return agrees('vitola')&&agreesNumber('ring_gauge')&&agreesNumber('length_inches')?'exact':'confirmVariant';
  if(kind==='pipe' && c.match.reference.variant){
    const shape=norm(d.shape_number);
    const name=norm(record.name);
    return shape&&(' '+name+' ').includes(' '+shape+' ')&&agrees('finish')?'exact':'confirmVariant';
  }
  return c.identity;
}

function allowedRows(kind, comparison) {
  return comparison.rows.filter(row => {
    if (!row.eligible || !WRITE_FIELDS[kind]?.[row.key]) return false;
    const value = row.proposed;
    const valid = row.key==='production_count' && Number.isInteger(value) && value>0 && value<=10000000 || typeof value === 'string' && hasPublicName(value) && value.length <= 300
      || row.key === 'tobacco_components' && Array.isArray(value) && value.length > 0 && value.length <= 20 &&
        value.every(v=>hasPublicName(v)&&v.length<=100);
    if (!valid) return false;
    const check = {[row.key]: value};
    schemaSafeModelFields(check, kind, []);
    return Object.hasOwn(check,row.key) && JSON.stringify(check[row.key]) === JSON.stringify(value);
  });
}

// One candidate only, retaining evidence and conflicts; no fuzzy match used to write.
export function buildCatalogProposal(kind, record, matches) {
  if (!Array.isArray(matches) || !matches.length) return {status:'notFound'};
  // Do not accept a possibly truncated lookup as unique.
  if (matches.length >= 10) return {status:'ambiguous'};
  const comparisons = matches.map(match => ({match, ...compareReference(kind,record,match,matches)}));
  const possible = comparisons.filter(c=>['exact','confirmVariant'].includes(c.identity));
  if (possible.length !== 1) return {status:comparisons.some(c=>c.identity==='ambiguous')?'ambiguous':'identityMismatch'};
  const c = possible[0];
  const rows = allowedRows(kind,c).filter(row=>{
    if(kind!=='pipe'||row.key!=='production_count')return true;
    const count=row.proposed;
    if(record.production_classification==='standard'||pipeEditionEvidence(record).count===1)return false;
    if(record.production_classification==='limited'&&count===1)return false;
    return !(Number(record.edition_number)>count);
  });
  const observations = c.rows.filter(row=>['missing','different'].includes(row.status) && !rows.includes(row));
  if (!rows.length && !observations.length) return {status:'current'};
  return {status:'review', proposal:{
    key:kind+':'+record.id, kind, recordId:record.id, name:record.name, identity:bulkIdentity(kind,record,c),
    signature:referenceReviewKey(kind,record), reference:c.match.reference,
    rows, observations,
  }};
}

export async function scanCatalog(api, account, {kinds=Object.keys(CATALOG_KINDS), target=null, lookupFn=lookup, isCurrent=()=>true}={}) {
  if (!sameAccount(account,await api.auth.me()) || !isCurrent()) throw new Error('Account changed');
  if(target && kinds.length!==1)throw new Error('Target requires exactly one catalog kind');
  const records=[];
  for (const kind of kinds) {
    const cfg=CATALOG_KINDS[kind];
    if (!cfg) throw new Error('Unknown catalog kind');
    if (!isCurrent()) throw new Error('Account changed');
    const entity=api.entities[cfg.entity];
    const rows=target? [await requireOwnedStorageRecord(entity,account,target)] : await readOwnedStorageRecords(entity,account);
    records.push(...rows.map(record=>({kind,record})));
  }
  const stats={checked:0, current:0, review:0, notFound:0, ambiguous:0, identityMismatch:0, skipped:0, errors:0};
  const proposals=[];
  const memo=new Map();
  let index=0;
  async function worker(){
    while(index<records.length && isCurrent()) {
      const {kind,record}=records[index++];
      if (!isOwnedStorageRecord(record,account)) throw new Error('Owner mismatch');
      const query=queryFor(kind,record);
      if(!query){stats.skipped++;continue;}
      stats.checked++;
      const key=kind+'|'+query.toLowerCase();
      if(!memo.has(key)) memo.set(key,Promise.resolve().then(()=>lookupFn(query,kind)));
      try {
        const matches=await memo.get(key);
        if(!Array.isArray(matches)) throw new Error('Catalog unavailable');
        const outcome=buildCatalogProposal(kind,record,matches);
        stats[outcome.status]++;
        if(outcome.proposal) proposals.push(outcome.proposal);
      } catch {stats.errors++;}
    }
  }
  await Promise.all(Array.from({length:3},worker));
  if (!isCurrent() || !sameAccount(account,await api.auth.me())) throw new Error('Account changed');
  return {stats,proposals:proposals.sort((a,b)=>a.name.localeCompare(b.name)), finishedAt:Date.now()};
}

function reviewFingerprint(proposal) {
  return JSON.stringify([proposal.identity,proposal.reference.id,proposal.reference.verifiedAt,
    proposal.reference.sourceUrl,proposal.reference.sourceName,proposal.reference.variant,proposal.rows.map(r=>[r.key,r.current??null,r.proposed])]);
}

// Selection is a separate input. Re-read the actual owner and record, re-query
// public evidence and rebuild the whitelist. Never accept a patch from the UI.
export async function commitCatalogProposal(api,account,proposal,{keys,confirmed,lookupFn=lookup,isCurrent=()=>true}={}) {
  if (!confirmed || !Array.isArray(keys) || !keys.length || !proposal?.rows?.length) throw new Error('Approval required');
  const cfg=CATALOG_KINDS[proposal.kind];
  if(!cfg || !isCurrent() || !sameAccount(account,await api.auth.me())) throw new Error('Account changed');
  const entity=api.entities[cfg.entity];
  const fresh=await requireOwnedStorageRecord(entity,account,proposal.recordId);
  if (referenceReviewKey(proposal.kind,fresh)!==proposal.signature) throw new Error('Record changed');
  const query=queryFor(proposal.kind,fresh);
  if(!query) throw new Error('Identity changed');
  const outcome=buildCatalogProposal(proposal.kind,fresh,await lookupFn(query,proposal.kind));
  if (!outcome.proposal || reviewFingerprint(outcome.proposal)!==reviewFingerprint(proposal)) throw new Error('Evidence changed');
  const selected=new Set(keys);
  const rows=outcome.proposal.rows.filter(row=>selected.has(row.key));
  if (!rows.length || rows.length!==selected.size) throw new Error('Invalid selection');
  const patch=Object.fromEntries(rows.map(row=>[WRITE_FIELDS[proposal.kind][row.key],row.proposed]));
  // Re-check after reference lookup so a concurrent edit during that lookup cannot
  // be overwritten. Single-ID conditional update also checks revision at write time.
  const latest=await requireOwnedStorageRecord(entity,account,proposal.recordId);
  if (!isCurrent() || !sameAccount(account,await api.auth.me()) || referenceReviewKey(proposal.kind,latest)!==proposal.signature || queryFor(proposal.kind,latest)!==query) throw new Error('Record changed');
  if (typeof latest.updated_date !== 'string' || !latest.updated_date.trim()) throw new Error('Record revision unavailable');
  const ownerCondition=latest.created_by_id ? {created_by_id:latest.created_by_id} : {created_by:latest.created_by,created_by_id:{$in:[null,'']}};
  const auditEvidence={source:outcome.proposal.reference.sourceName,url:outcome.proposal.reference.sourceUrl,verifiedAt:outcome.proposal.reference.verifiedAt,referenceId:outcome.proposal.reference.id};
  const changes=rows.map(row=>({field:WRITE_FIELDS[proposal.kind][row.key],before:row.current??null,after:row.proposed}));
  const intent=api.entities.CatalogAuditIntent?await prepareCatalogAudit(api,account,{kind:proposal.kind,recordId:proposal.recordId,revision:latest.updated_date,changes,reference:auditEvidence}):null;
  if(!isCurrent()||!sameAccount(account,await api.auth.me()))throw Error('Account changed');
  const saved=await entity.updateMany({id:proposal.recordId,updated_date:latest.updated_date,...ownerCondition},{$set:patch});
  if (saved?.success!==true || saved.updated!==1 || saved.has_more) throw new Error('Record changed or save could not be verified');
  const updated=await requireOwnedStorageRecord(entity,account,proposal.recordId);
  if (!Object.entries(patch).every(([key,value])=>JSON.stringify(updated[key])===JSON.stringify(value))) throw new Error('Save could not be verified');
  let auditSaved=true;
  let recoveryVerified=false;
  if(intent)try{await advanceCatalogAudit(api,account,intent.id,'prepared','verified',updated.updated_date);recoveryVerified=true;}catch{/* prepared intent remains for manual review */}
  try {
    if(!isCurrent() || !sameAccount(account,await api.auth.me())) throw new Error('Account changed before audit');
    await api.entities.CollectionActivity.create({
      record_entity:cfg.entity, record_id:proposal.recordId, record_name:latest.name,
      ...(intent?{recovery_id:intent.id}:{}),
      module_key:cfg.module, event_type:'updated', summary:'Verified catalog corrections approved',
      detail:JSON.stringify({source:outcome.proposal.reference.sourceName,url:outcome.proposal.reference.sourceUrl,
        verifiedAt:outcome.proposal.reference.verifiedAt,referenceId:outcome.proposal.reference.id,
        changes}),
      changed_fields:Object.keys(patch), actor_email:account.email,occurred_at:new Date().toISOString(),
    });
  } catch { auditSaved=false; }
  if(auditSaved&&recoveryVerified)try{await advanceCatalogAudit(api,account,intent.id,'verified','recorded');}catch{/* existing audit can be reconciled by recovery ID */}
  return {updated,auditSaved,fields:rows.length};
}

// Only a date, result counts and the on/off choice persist locally; no owned
// record data, names, source links, or draft patches in browser storage.
export const CHECK_INTERVAL=7*24*60*60*1000;
// The Base44 editor can open production and test data in the same origin with
// the same account. Capture the environment at document load, before SPA routing
// drops the query parameter. Keep the existing production preference keys.
export function catalogCheckEnvironment(search=typeof window==='undefined'?'':window.location.search){
  return new URLSearchParams(search).get('base44_data_env')==='dev'?'dev':'prod';
}
const CHECK_ENV=catalogCheckEnvironment();
const envPrefix=environment=>environment==='dev'?'ck:catalog-check:dev:':'ck:catalog-check:';
const storageKey=(account,environment)=>account?.id?envPrefix(environment)+'v1:'+account.id:null;
const scopeKey=(account,kinds,environment)=>{
  if(!account?.id||!Array.isArray(kinds)||!kinds.length||kinds.some(kind=>!Object.hasOwn(CATALOG_KINDS,kind)))return null;
  return envPrefix(environment)+'v2:'+account.id+':'+[...new Set(kinds)].sort().join(',');
};
const timestamp=value=>Number.isFinite(value)&&value>0?value:0;
const pendingCount=value=>Number.isInteger(value)&&value>=0?value:0;
function readCheck(storage,key){
  try{return JSON.parse(storage?.getItem(key)||'{}')||{};}catch{return {};}
}
// The opt-out remains account-wide. A completed scan applies only to the
// enabled module scope that was actually checked, not newly enabled modules.
export function loadCatalogCheck(storage,account,kinds=null,environment=CHECK_ENV){
  const key=storageKey(account,environment);
  if(!key) return {enabled:false,lastRun:0,pending:0};
  const preference=readCheck(storage,key);
  const scope=scopeKey(account,kinds,environment);
  const value=scope?readCheck(storage,scope):preference;
  return {enabled:preference.enabled!==false,lastRun:timestamp(value.lastRun),pending:pendingCount(value.pending),
    ...(scope?{retryAfter:timestamp(value.retryAfter),invalidatedAt:timestamp(value.invalidatedAt)}:{})};
}
export function saveCatalogCheck(storage,account,state,kinds=null,environment=CHECK_ENV){
  const key=storageKey(account,environment);
  if(!key)return;
  try {
    const scope=scopeKey(account,kinds,environment);
    const values={lastRun:timestamp(state.lastRun),pending:pendingCount(state.pending)};
    if(scope){
      // Legacy preference survives migration; don't copy its unspecific scan date.
      storage.setItem(key,JSON.stringify({...readCheck(storage,key),enabled:state.enabled!==false}));
      storage.setItem(scope,JSON.stringify({...values,retryAfter:timestamp(state.retryAfter),invalidatedAt:timestamp(state.invalidatedAt)}));
    }else storage.setItem(key,JSON.stringify({...values,enabled:state.enabled!==false}));
  }catch{/* private mode */}
}
export const CATALOG_RETRY_INTERVAL=60*60*1000;
export function catalogCheckDue(state,now=Date.now()){
  return state.enabled && !(state.retryAfter>now&&state.retryAfter-now<=CATALOG_RETRY_INTERVAL) &&
    (state.lastRun<=0 || now-state.lastRun>=CHECK_INTERVAL || state.lastRun>now);
}
