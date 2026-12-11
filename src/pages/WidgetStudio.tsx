import { useEffect, useState } from 'react';
import { LayoutGrid, ExternalLink, Smartphone, Monitor, Download, CheckCircle2, Circle, Sun, ListTodo, Dumbbell, Flame, Timer, CalendarDays, Utensils, ShoppingCart, ChartNoAxesCombined, Plus, Cloud, Package, Heart, ArrowRightCircle, Play } from 'lucide-react';
import { useFlow } from '../state';
import { catalog, upcoming, summaries, type WidgetSummary } from '../widgets/core.js';
import { PageHeading } from '../components/ui';
import { widgetVisual, palettes } from '../widgets/design.js';
import './widgets.css';
const icons:Record<string,typeof LayoutGrid>={today:Sun,routine:CheckCircle2,tasks:ListTodo,fitness:Dumbbell,streak:Flame,focus:Timer,calendar:CalendarDays,meals:Utensils,shopping:ShoppingCart,progress:ChartNoAxesCombined,quick:Plus,sync:Cloud,inventory:Package,recipes:Heart,next:ArrowRightCircle};
const themes = { auto:'#a1edbd',sage:palettes.sage.dark,lavender:palettes.lavender.dark,clay:palettes.clay.dark,blue:palettes.blue.dark,graphite:palettes.graphite.dark } as const;
type Theme = keyof typeof themes;
type Size = 'small' | 'medium' | 'large';
export function WidgetCard({ item, size, mode, accent, onOpen, theme }: { item: WidgetSummary; size: Size; mode: 'dark' | 'light' | 'auto'; accent: string; onOpen?: () => void; theme?: string }) {
 const activeMode=mode==='auto'?(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'):mode;
 const v=widgetVisual(item.id,activeMode,theme||'auto');
 const Icon=icons[item.id]||LayoutGrid;
 const count=size==='small'?2:size==='medium'?3:6;
 const rows=item.rows.slice(0,count);
 const list=(kind:string)=>rows.length?<ul className={'fw2-list fw2-'+kind}>{rows.map((r,i)=><li key={i}>
  {kind==='calendar'?<b className="fw2-date">{r.detail}</b>:kind==='checklist'?r.done?<CheckCircle2 size={15}/>:<Circle size={15}/>:kind==='shopping'?<Circle size={15}/>:kind==='favorites'?<Heart size={15}/>:kind==='stock'?<Package size={15}/>:<i className={'fw2-dot '+(r.detail==='Haute'?'urgent':'')}/>}
  <span>{r.text}</span>{kind!=='calendar'&&r.detail&&<small>{r.detail}</small>}</li>)}</ul>:<div className="fw2-empty">Rien à afficher pour le moment.</div>;
 const stat=(primary=item.primary,secondary=item.secondary)=><div className="fw2-stat"><strong>{primary}</strong><span>{secondary}</span></div>;
 const center=(primary=item.primary,secondary=item.secondary)=><div className="fw2-center"><Icon className="fw2-hero-icon"/>{stat(primary,secondary)}</div>;
 const chart=()=> <div className="fw2-chart">{(item.trend||[]).map((x,i)=><div key={i}><div className="fw2-chart-track"><i style={{height:Math.max(3,x.percent)+'%',opacity:i===6?1:.7}}/></div><small>{x.label}</small></div>)}</div>;
 const ring=()=> <svg className="fw2-ring" viewBox="0 0 120 120" role="img" aria-label={item.primary}><circle cx="60" cy="60" r="48" stroke="currentColor" opacity=".12" strokeWidth="10" fill="none"/><circle cx="60" cy="60" r="48" stroke="var(--fw-accent)" strokeWidth="10" fill="none" strokeLinecap="round" strokeDasharray={Math.max(0,Math.min(100,item.percent||0))*3.016+' 301.6'} transform="rotate(-90 60 60)" opacity={item.percent?1:0}/><text x="60" y="65" fontSize={item.primary.replace(/\s/g,'').length>4?21:29} textAnchor="middle" fill="currentColor" fontWeight="750">{item.primary.replace(/\s/g,'')}</text></svg>;
 let body:React.ReactNode;
 switch(item.id){
 case 'today':body=<div className="fw2-today">{ring()}<div>{stat(item.secondary,'Routines du jour')}{size!=='small'&&list('summary')}</div></div>;break;
 case 'routine':body=<>{stat()}{list('checklist')}</>;break;
 case 'tasks':body=<>{stat(item.primary,'À faire')}{list('priority')}</>;break;
 case 'fitness':body=<div className="fw2-today">{ring()}<div>{stat(item.secondary,'Basket & sport')}{size!=='small'&&list('checklist')}</div></div>;break;
 case 'streak':body=<>{center(item.primary,'Jours réussis')}{size==='large'&&chart()}</>;break;
 case 'focus':body=<div className="fw2-center fw2-focus">{stat('05:00','Un moment pour vous')}<span className="fw2-pill"><Play size={13}/> Ouvrir le minuteur</span></div>;break;
 case 'calendar':body=<>{stat(item.primary,'Dans les 7 jours')}{list('calendar')}</>;break;
 case 'meals':body=<div className="fw2-split"><div className="fw2-center"><Utensils className="fw2-hero-icon"/><div className="fw2-caption">{item.primary} repas à choisir</div></div><div className="fw2-meal"><strong>{item.rows[0]?.text||'Menu à composer'}</strong>{size!=='small'&&<small>Menu de la semaine</small>}{size==='large'&&list('summary')}</div></div>;break;
 case 'shopping':body=<>{stat(item.primary,'À acheter')}{list('shopping')}</>;break;
 case 'progress':body=<>{stat(item.primary,'7 derniers jours')}{chart()}</>;break;
 case 'quick':body=<div className="fw2-center"><span className="fw2-plus"><Plus size={36}/></span><strong>Nouvelle tâche</strong></div>;break;
 case 'sync':body=center(item.primary,item.secondary);break;
 case 'inventory':body=<>{stat(item.primary,'Produits en stock')}{list('stock')}</>;break;
 case 'recipes':body=<div className="fw2-split">{center(item.primary,'Recettes favorites')}{size!=='small'&&list('favorites')}</div>;break;
 case 'next':body=center(item.primary,item.secondary);break;
 default:body=stat();
 }
 return <article className={'fw-card fw2 fw-'+size+' fw-'+activeMode+' fw2-layout-'+v.layout} style={{'--fw-accent':theme?v.color:accent||v.color,'--fw-bg':v.background,'--fw-fg':v.foreground,'--fw-muted':v.muted} as React.CSSProperties}>
 <header><Icon size={15}/><span>{v.label}</span><b>flow.</b></header>
 <div className="fw2-body">{body}</div>
 <button type="button" className="fw-open" onClick={onOpen} aria-label={'Ouvrir '+item.title}>Ouvrir <ExternalLink size={12}/></button>
 </article>;
}
const read = (scope:string) => {try{return JSON.parse(localStorage.getItem('flow-widget-style:'+scope)||'{}')}catch{return {}}};
export function WidgetStudio({ go }: { go: (p: import('../App').Page) => void }) {
 const {records,date,scope,syncStatus,pending,online}=useFlow();
 const [prefs,setPrefs]=useState(()=>read(scope));
 const size:Size=['small','medium','large'].includes(prefs.size)?prefs.size:'medium';
 const mode:'dark'|'light'|'auto'=['dark','light','auto'].includes(prefs.mode)?prefs.mode:'auto';
 const theme:Theme=Object.hasOwn(themes,prefs.theme)?prefs.theme:'auto';
 const [filter,setFilter]=useState('');
 const [copied,setCopied]=useState('');
 const [share,setShare]=useState(()=>localStorage.getItem('flow-widget-share:'+scope)==='yes');
 const data=summaries(records,date,{status:online?syncStatus:'Hors ligne',detail:pending?pending+' en attente':'Sur cet appareil',at:new Date().toISOString()});
 function change(p:object){const next={...prefs,...p};setPrefs(next);localStorage.setItem('flow-widget-style:'+scope,JSON.stringify(next));}
 function toggleShare(){const next=!share;localStorage.setItem('flow-widget-share:'+scope,next?'yes':'no');setShare(next);window.dispatchEvent(new Event('flow-widget-consent'));}
 const param=(id:string)=>[id,mode,theme].join('|');
 async function copy(id:string){try{await navigator.clipboard.writeText(param(id));setCopied(id);}catch{setCopied('error');}}
 const base=import.meta.env.BASE_URL;
 const [script,setScript]=useState('');
 const [scriptStatus,setScriptStatus]=useState('');
 useEffect(()=>{let mounted=true;fetch(base+'widgets/Flow.js',{cache:'no-store'}).then(r=>{if(!r.ok)throw Error('script');return r.text();}).then(t=>{if(mounted&&t.includes('Flow V2 — family-aware'))setScript(t);}).catch(()=>{});return()=>{mounted=false;};},[base]);
 async function copyScript(){try{await navigator.clipboard.writeText(script);setScriptStatus('Script V2 copié. Collez-le dans votre script Flow existant.');}catch{setScriptStatus('Utilisez le lien du script pour copier son contenu manuellement.');}}
 return <>
  <PageHeading eyebrow="VOTRE QUOTIDIEN, EN UN COUP D’ŒIL" title="Widget Studio" description="Composez vos widgets. Les aperçus utilisent vos données locales."/>
  <section className="panel fw-controls">
   <h2><LayoutGrid size={20}/> Personnaliser</h2>
   <div className="fw-options">
    <label>Taille<select value={size} onChange={e=>change({size:e.target.value})}><option value="small">Petit</option><option value="medium">Moyen</option><option value="large">Grand</option></select></label>
    <label>Apparence<select value={mode} onChange={e=>change({mode:e.target.value})}><option value="auto">Automatique</option><option value="dark">Sombre</option><option value="light">Clair</option></select></label>
    <label>Couleur<select value={theme} onChange={e=>change({theme:e.target.value})}><option value="auto">Couleur du module</option><option value="sage">Sauge</option><option value="lavender">Lavande</option><option value="clay">Terracotta</option><option value="blue">Bleu</option><option value="graphite">Graphite</option></select></label>
    <label>Rechercher<input value={filter} onChange={e=>setFilter(e.target.value)} placeholder="Routine, repas…"/></label>
   </div>
   <p className="small-text muted">Ces préférences sont locales. Le paramètre à copier permet d’appliquer le même style dans Scriptable.</p>
  </section>
  <div className={"fw-grid fw2-grid-"+size}>{catalog.filter(x=>(x.title+' '+x.id).toLowerCase().includes(filter.toLowerCase())).map(x=><div key={x.id} className="fw-item">
   <WidgetCard item={data[x.id]} size={size} mode={mode} accent={themes[theme]} theme={theme} onOpen={()=>go(x.page as import('../App').Page)}/>
   <div className="fw-item-tools"><code>{param(x.id)}</code><button className="button small" onClick={()=>void copy(x.id)}>{copied===x.id?<><CheckCircle2 size={14}/> Copié</>:'Copier'}</button></div>
  </div>)}</div>
  {copied==='error' && <p role="status">Copiez le paramètre manuellement.</p>}
  <section className="panel fw-install"><h2><Smartphone size={20}/> iPhone & iPad</h2><p>Scriptable utilise son propre compte Flow et un cache local. Pour la V2, remplacez le code du script Flow existant, sans changer son nom. Les paramètres et la session sont conservés.</p><button className="button primary" disabled={!script} onClick={()=>void copyScript()}>Copier le script V2</button><a className="button" href={base+'widgets/Flow.js'} target="_blank" rel="noreferrer"><Download size={16}/> Ouvrir le script</a>{scriptStatus&&<p role="status">{scriptStatus}</p>}<a className="button" href={base+'widgets/guide.html'} target="_blank" rel="noreferrer">Guide d’installation</a></section>
  <section className="panel fw-install"><h2><Monitor size={20}/> Windows 11</h2><p>Le tableau de widgets Windows peut afficher un résumé local de Flow. Les valeurs sont masquées par défaut. Les fenêtres compactes permettent de cocher vos routines depuis le bureau.</p><label className="setting-toggle"><span>Autoriser les résumés personnels sur les widgets Windows (visibles à l’écran)</span><input type="checkbox" checked={share} onChange={toggleShare}/></label><p className="small-text muted">Le système peut conserver temporairement la dernière carte affichée. Désactivez ce partage avant de céder votre PC.</p><a className="button" href={base+'?widget=desktop'} target="_blank" rel="noreferrer">Ouvrir le tableau compact</a><a className="button" href={base+'widgets/guide.html'} target="_blank" rel="noreferrer">Guide Windows</a></section>
  <section className="panel"><h2>À venir</h2>{upcoming.map(x=><p key={x.id}><strong>{x.title}</strong> — {x.description}</p>)}</section>
 </>;
}
