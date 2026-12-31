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
  return {load:()=>sync(),change:op=>sync(op),local:getLocal};
}
