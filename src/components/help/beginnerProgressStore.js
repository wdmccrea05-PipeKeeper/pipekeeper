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
export function createBeginnerProgressStore({auth,storage,account,module}){
  const field=beginnerAccountField(module),key=beginnerProgressKey(account,module),pendingKey=key?key+':pending':null;
  const getLocal=()=>readBeginnerProgress(storage,account,module);
  const getPending=()=>safe(()=>{const a=JSON.parse(storage?.getItem(pendingKey)||'[]');return Array.isArray(a)?a:[];},[]);
  const putPending=ops=>safe(()=>{if(!pendingKey||!storage)return false;ops.length?storage.setItem(pendingKey,JSON.stringify(ops)):storage.removeItem(pendingKey);return true;},false);
  const hasLocal=()=>safe(()=>!!(key&&storage?.getItem(key)!=null),false);
  const persist=p=>saveBeginnerProgress(storage,account,module,p);
  const assertAccount=async()=>{const user=await auth.me();if(!sameAccount(account,user))throw new Error('Account changed');return user;};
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
      persist(next);putPending([]);
      return {progress:next,status:'synced'};
    }catch{
      return {progress:optimistic,status:queued&&cached?'local':'unsaved'};
    }
  };
  return {load:()=>sync(),change:op=>sync(op),local:getLocal};
}
