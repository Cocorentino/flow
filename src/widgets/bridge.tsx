import { useEffect, useRef } from 'react';
import { useFlow } from '../state';
import { useAuth } from '../data/auth';
import { summaries } from './core.js';
import { readRecords } from '../data/db';

export function WidgetBridge(){
 const {scope,records,date,ready,pending,syncStatus,online}=useFlow();
 const {ready:authReady}=useAuth();
 const sequence=useRef(0);
 useEffect(()=>{
  if(!('serviceWorker' in navigator))return;
  const publish=()=>{
   const id=++sequence.current;
   // Consent is per account. The Windows host gets summaries only, never raw records or tokens.
   const permitted=authReady&&ready&&localStorage.getItem('flow-widget-share:'+scope)==='yes';
   void (async()=>{
    const r=await navigator.serviceWorker.ready;
    // Read the exact scope from IndexedDB: React may briefly retain the previous account's records during login/logout.
    const rows=permitted?await readRecords(scope):[];
    if(id!==sequence.current)return;
    const allowed=permitted&&localStorage.getItem('flow-widget-share:'+scope)==='yes';
    const snapshot=allowed?{date,at:new Date().toISOString(),items:summaries(rows,date,{status:online?syncStatus:'Hors ligne',detail:pending?pending+' en attente':'Sur cet appareil'})}:null;
    r.active?.postMessage({type:'FLOW_WIDGET_SNAPSHOT',snapshot});
   })().catch(()=>{});
  };
  publish();window.addEventListener('flow-widget-consent',publish);window.addEventListener('storage',publish);navigator.serviceWorker.addEventListener('controllerchange',publish);
  return()=>{sequence.current++;window.removeEventListener('flow-widget-consent',publish);window.removeEventListener('storage',publish);navigator.serviceWorker.removeEventListener('controllerchange',publish);};
 },[scope,records,date,ready,authReady,pending,syncStatus,online]);
 return null;
}
