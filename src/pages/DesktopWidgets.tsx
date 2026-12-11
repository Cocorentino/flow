import { useState } from 'react';
import { Circle, CheckCircle2, ExternalLink, LayoutGrid } from 'lucide-react';
import { useFlow } from '../state';
import { makeRecord, ofKind } from '../domain/model';
import { habitDue, habitDone, taskDue, taskDone } from '../domain/logic';
import { catalog, summaries } from '../widgets/core.js';
import { WidgetCard } from './WidgetStudio';
import './widgets.css';
export function DesktopWidgets(){
 const {records,date,ready,scope,save,online,pending,syncStatus}=useFlow();
 const [chosen,setChosen]=useState(()=>{try{const p=JSON.parse(localStorage.getItem('flow-desktop-widgets:'+scope)||'null');return Array.isArray(p)?p.filter(x=>catalog.some(y=>y.id===x)) as string[]:['today','routine','tasks'];}catch{return ['today','routine','tasks'];}});
 const [edit,setEdit]=useState(false);
 const [busy,setBusy]=useState('');
 const [error,setError]=useState('');
 const data=summaries(records,date,{status:online?syncStatus:'Hors ligne',detail:pending?pending+' en attente':'Sur cet appareil'});
 const change=(id:string)=>{const next=chosen.includes(id)?chosen.filter(x=>x!==id):[...chosen,id];setChosen(next);localStorage.setItem('flow-desktop-widgets:'+scope,JSON.stringify(next));};
 const go=(page:string)=>location.assign(import.meta.env.BASE_URL+'?page='+encodeURIComponent(page));
 const habits=ofKind(records,'habit').filter(h=>habitDue(h,date)),tasks=ofKind(records,'task').filter(t=>taskDue(t,date)&&!taskDone(t,date));
 async function toggle(id:string,done:boolean){setBusy(id);setError('');try{await save(makeRecord('check',{habitId:id,date,done:!done},'check:'+id+':'+date));}catch{setError('Impossible de modifier la routine. Réessayez depuis Flow.');}finally{setBusy('');}}
 return <main className="fw-desktop">
  <header><h1>flow.</h1><button className="button small" onClick={()=>setEdit(!edit)}><LayoutGrid size={16}/> Composer</button><button className="button small" onClick={()=>go('accueil')}><ExternalLink size={16}/> Flow</button></header>
  <p className="small-text muted">{ready?(online?syncStatus:'Hors ligne'):'Chargement…'}</p>
  {edit&&<section className="panel">{catalog.map(x=><label key={x.id} className="setting-toggle"><span>{x.title}</span><input type="checkbox" checked={chosen.includes(x.id)} onChange={()=>change(x.id)}/></label>)}</section>}
  {ready&&<div className="fw-grid">{chosen.map(id=>{const x=data[id];return x&&<div className="fw-item" key={id}><WidgetCard item={x} size="medium" mode="dark" accent="#8ecab0" theme="auto" onOpen={()=>go(x.page)}/>
   {id==='routine'&&<div className="fw-list">{habits.map(h=>{const done=habitDone(records,h.id,date);return <button key={h.id} type="button" disabled={busy===h.id} aria-pressed={done} onClick={()=>void toggle(h.id,done)}>{done?<CheckCircle2 size={18}/>:<Circle size={18}/>} {h.data.title}</button>})}</div>}
   {id==='tasks'&&<div className="fw-list">{tasks.slice(0,5).map(t=><button key={t.id} type="button" onClick={()=>go('taches')}><Circle size={17}/> {t.data.title}</button>)}</div>}
  </div>})}</div>}
  {error&&<p role="alert">{error}</p>}
  {ready&&!chosen.length&&<p>Choisissez vos widgets avec Composer.</p>}
 </main>;
}
