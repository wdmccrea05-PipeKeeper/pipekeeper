import {fetchAllEntities} from '@/lib/base44/fetchAllEntities';
import {BEGINNER_GUIDES,beginnerProgressKey,readBeginnerProgress,saveBeginnerProgress} from './beginnerGuides';
const identity=u=>u?.id||u?.auth_user_id;
const email=u=>String(u?.email||'').trim().toLowerCase();
const sameAccount=(a,b)=>identity(a)&&identity(b)?identity(a)===identity(b):!!email(a)&&email(a)===email(b);
export const beginnerAccountField=module=>BEGINNER_GUIDES[module]?'beginner_'+module+'_progress':null;
const normalized=(m,p)=>({selected:p?.selected===true,completed:[...new Set((Array.isArray(p?.completed)?p.completed:[]).filter(id=>BEGINNER_GUIDES[m]?.tasks.some(t=>t.id===id)))]});
const apply=(m,p,op)=>{
  if(op?.kind==='select')return {...p,selected:op.value===true};
  if(op?.kind==='restart')return {selected:true,completed:[]};
  if(op?.kind==='task'&&BEGINNER_GUIDES[m]?.tasks.some(t=>t.id===op.id))return {selected:true,completed:op.value?[...new Set([...p.completed,op.id])]:p.completed.filter(id=>id!==op.id)};
  return p;
};
const same=(a,b)=>a.selected===b.selected&&a.completed.length===b.completed.length&&a.completed.every(id=>b.completed.includes(id));
const decode=(m,value)=>{
  if(value==null||value==='')return null;
  const p=typeof value==='string'?JSON.parse(value):value;
  if(!p||p.version!==1||typeof p.selected!=='boolean'||!Array.isArray(p.completed))throw new Error('Unsupported checklist data');
  return normalized(m,p);
};
const safe=(fn,fallback)=>{try{return fn();}catch{return fallback;}};
/** Account-scoped local cache plus explicit, idempotent pending task operations.
 * Remote reset is authoritative; migrate older local state only if no account
 * value exists. On recovery, replay task changes rather than replacing another
 * device's whole checklist with a stale local snapshot. */
export function createBeginnerProgressStore({auth,storage,account,module,entity}){
  const field=beginnerAccountField(module),key=beginnerProgressKey(account,module),pendingKey=key?key+':pending':null;
  // The previous guide used the merged UserProfile ID; it is not the auth User ID.
  // Migrate that account's known local alias only when a canonical cache is absent.
  const legacyAccount=account?.beginnerLegacyProfileId&&account.beginnerLegacyProfileId!==account.id?{id:account.beginnerLegacyProfileId}:null;
  const legacyKey=legacyAccount?beginnerProgressKey(legacyAccount,module):null;
  const localKeyExists=k=>safe(()=>!!(k&&storage?.getItem(k)!=null),false);
  const getLocal=()=>readBeginnerProgress(storage,!localKeyExists(key)&&localKeyExists(legacyKey)?legacyAccount:account,module);
  const readPending=k=>safe(()=>{const a=JSON.parse(storage?.getItem(k)||'[]');return Array.isArray(a)?a:[];},[]);
  const getPending=()=>readPending(pendingKey).concat(!localKeyExists(key)&&legacyKey?readPending(legacyKey+':pending'):[]);
  const putPending=ops=>safe(()=>{if(!pendingKey||!storage)return false;ops.length?storage.setItem(pendingKey,JSON.stringify(ops)):storage.removeItem(pendingKey);return true;},false);
  const hasLocal=()=>localKeyExists(key)||localKeyExists(legacyKey);
  const persist=p=>saveBeginnerProgress(storage,account,module,p);
  const assertAccount=async()=>{const user=await auth.me();if(!sameAccount(account,user))throw new Error('Account changed');return user;};
  const validOp=op=>op&&(['select','restart'].includes(op.kind)||op.kind==='task'&&BEGINNER_GUIDES[module]?.tasks.some(t=>t.id===op.id));
  const uid=()=>globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);
  // One storage entry per operation prevents independent tabs from stomping a queue.
  const prefix=pendingKey?pendingKey+':op:':null;
  const entries=()=>safe(()=>Array.from({length:storage?.length||0},(_,i)=>storage.key(i)).filter(k=>prefix&&k?.startsWith(prefix)).map(k=>JSON.parse(storage.getItem(k))).filter(o=>validOp(o)&&o.operation_id),[]);
  const queue=op=>safe(()=>{if(!prefix||!storage)return false;storage.setItem(prefix+op.operation_id,JSON.stringify(op));return true;},false);
  const remove=id=>safe(()=>storage?.removeItem(prefix+id),null);
  const readRemote=()=>fetchAllEntities(entity,{module,created_by_id:identity(account)},'created_date',500,100,undefined,{strict:true});
  const rowOp=r=>({kind:r.kind,id:r.task_id,value:r.value,operation_id:r.operation_id});
  const ordered=rows=>[...rows].sort((a,b)=>String(a.created_date||'').localeCompare(String(b.created_date||''))||String(a.id||a.operation_id).localeCompare(String(b.id||b.operation_id)));
  const unique=rows=>{const seen=new Set();return ordered(rows).filter(r=>r.operation_id&&!seen.has(r.operation_id)&&seen.add(r.operation_id));};
  const replay=(baseline,rows)=>{
    let p=baseline??normalized(module,null);
    const distinct=unique(rows);
    // Local-only historical migration is a baseline, never an operation after a reset.
    if(baseline===null)for(const r of distinct.filter(r=>r.kind?.startsWith('legacy-')))p=apply(module,p,{...rowOp(r),kind:r.kind.slice(7)});
    for(const r of distinct.filter(r=>!r.kind?.startsWith('legacy-')))if(validOp(rowOp(r)))p=apply(module,p,rowOp(r));
    return normalized(module,p);
  };
  const append=async row=>{await assertAccount();await entity.create({module,operation_id:row.operation_id,kind:row.kind,...(row.id?{task_id:row.id}:{}),...(typeof row.value==='boolean'?{value:row.value}:{})});};
  const syncJournal=async op=>{
    const local=getLocal(),localExists=hasLocal(),optimistic=normalized(module,op?apply(module,local,op):local);
    if(!field||!key)return {progress:optimistic,status:'guest'};
    const legacyPending=getPending().filter(validOp);
    // Migrate the old local queue without dropping it until its journal writes are verified.
    const oldOps=legacyPending.map((o,i)=>({...o,operation_id:'legacy-queue-'+i+'-'+o.kind+'-'+(o.id||'')+'-'+String(o.value)}));
    const fresh=op&&validOp(op)?{...op,operation_id:uid()}:null;
    const queued=!fresh||queue(fresh),cached=!fresh||persist(optimistic);
    const ops=[...oldOps,...entries(),...(fresh&&!queued?[fresh]:[])];
    // In memory storage mocks or inaccessible key enumeration, still send the current operation.
    if(fresh&&!ops.some(o=>o.operation_id===fresh.operation_id))ops.push(fresh);
    try{
      const user=await assertAccount(),baseline=decode(module,user[field]);
      let rows=await readRemote();const seen=new Set(rows.map(r=>r.operation_id));
      if(baseline===null&&localExists&&!rows.length){
        const imports=[...(local.selected?[{kind:'legacy-select',operation_id:'legacy-select',value:true}]:[]),...local.completed.map(id=>({kind:'legacy-task',id,operation_id:'legacy-task-'+id,value:true}))];
        for(const o of imports)if(!seen.has(o.operation_id)){await append(o);seen.add(o.operation_id);}
      }
      for(const o of ops)if(!seen.has(o.operation_id)){await append(o);seen.add(o.operation_id);}
      await assertAccount();rows=await readRemote();
      const verified=new Set(rows.map(r=>r.operation_id));
      if(ops.some(o=>!verified.has(o.operation_id)))throw new Error('Checklist save was not verified');
      const next=replay(baseline,rows);
      await assertAccount();
      if(baseline!==null||rows.length||ops.length){persist(next);for(const o of ops)remove(o.operation_id);putPending([]);if(legacyKey)safe(()=>storage?.removeItem(legacyKey+':pending'),null);}
      return {progress:next,status:'synced'};
    }catch{return {progress:optimistic,status:queued&&cached?'local':'unsaved'};}
  };
  const sync=async(op)=>{
    const local=getLocal(),originalPending=getPending(),ops=op?[...originalPending,op]:originalPending;
    const optimistic=normalized(module,op?apply(module,local,op):local);
    const localExists=hasLocal();
    const queued=!op||putPending(ops),cached=!op||persist(optimistic);
    if(!field||!key)return {progress:optimistic,status:'guest'};
    try{
      const user=await assertAccount(),remote=decode(module,user[field]);
      let next=remote??local;
      for(const operation of ops)next=apply(module,next,operation);
      next=normalized(module,next);
      if((remote===null&&(localExists||ops.length))||(remote&&!same(remote,next))){
        await auth.updateMe({[field]:JSON.stringify({version:1,...next})});
        const fresh=await assertAccount(),verified=decode(module,fresh[field]);
        if(!verified||!same(verified,next))throw new Error('Checklist save was not verified');
      }
      // An empty initial read must not shadow a legacy profile cache that is discovered after profile loading.
      if(remote!==null||localExists||ops.length){persist(next);putPending([]);if(legacyKey)safe(()=>storage?.removeItem(legacyKey+':pending'),null);}
      return {progress:next,status:'synced'};
    }catch{
      return {progress:optimistic,status:queued&&cached?'local':'unsaved'};
    }
  };
  return {load:()=>entity?syncJournal():sync(),change:op=>entity?syncJournal(op):sync(op),local:getLocal};
}
