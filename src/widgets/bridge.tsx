import { useEffect, useRef } from 'react';
import { useFlow } from '../state';
import { useAuth } from '../data/auth';
import { summaries } from './core.js';
const STORE='flow-widget-private-v1';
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
   const message={type:'FLOW_WIDGET_SNAPSHOT',store:STORE,snapshot:permitted?{date,at:new Date().toISOString(),items:summaries(records,date,{status:online?syncStatus:'Hors ligne',detail:pending?pending+' en attente':'Sur cet appareil'})}:null};
   void navigator.serviceWorker.ready.then(r=>{if(id===sequence.current)r.active?.postMessage(message);}).catch(()=>{});
  };
  publish();window.addEventListener('flow-widget-consent',publish);window.addEventListener('storage',publish);navigator.serviceWorker.addEventListener('controllerchange',publish);
  return()=>{sequence.current++;window.removeEventListener('flow-widget-consent',publish);window.removeEventListener('storage',publish);navigator.serviceWorker.removeEventListener('controllerchange',publish);};
 },[scope,records,date,ready,authReady,pending,syncStatus,online]);
 return null;
}
