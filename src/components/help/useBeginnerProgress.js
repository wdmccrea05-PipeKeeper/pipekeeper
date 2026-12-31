import {useEffect,useMemo,useRef,useState} from 'react';
import {base44} from '@/api/base44Client';
import {createBeginnerProgressStore} from './beginnerProgressStore';
export function beginnerStorage(){try{return window.localStorage;}catch{return null;}}
export const beginnerStore=(account,module)=>createBeginnerProgressStore({auth:base44.auth,entity:base44.entities.BeginnerGuideOperation,storage:beginnerStorage(),account,module});
export function useBeginnerProgress(account,module){
  const store=useMemo(()=>beginnerStore(account,module),[account?.id,account?.auth_user_id,account?.email,account?.beginnerLegacyProfileId,module]);
  const [result,setResult]=useState(()=>({progress:store.local(),status:account?'loading':'guest'}));
  const [busy,setBusy]=useState(false);
  const alive=useRef(null),lock=useRef(false);
  useEffect(()=>{
    const token={};alive.current=token;lock.current=false;setBusy(false);setResult({progress:store.local(),status:account?'loading':'guest'});
    if(account)store.load().then(next=>{if(alive.current===token)setResult(next);});
    const refresh=()=>{if(!account||lock.current||alive.current!==token)return;lock.current=true;setBusy(true);store.load().then(next=>{if(alive.current===token)setResult(next);}).finally(()=>{if(alive.current===token){lock.current=false;setBusy(false);}});};
    window.addEventListener("focus",refresh);window.addEventListener("online",refresh);
    return()=>{window.removeEventListener("focus",refresh);window.removeEventListener("online",refresh);if(alive.current===token)alive.current=null;};
  },[store]);
  const change=async op=>{
    if(!account||lock.current||result.status==='loading')return;
    const token=alive.current;lock.current=true;setBusy(true);
    try{const next=op?await store.change(op):await store.load();if(alive.current===token)setResult(next);}
    finally{if(alive.current===token){lock.current=false;setBusy(false);}}
  };
  return {...result,busy,change};
}
