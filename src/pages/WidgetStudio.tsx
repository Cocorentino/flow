import { useState } from 'react';
import { LayoutGrid, ExternalLink, Smartphone, Monitor, Download, CheckCircle2 } from 'lucide-react';
import { useFlow } from '../state';
import { catalog, upcoming, summaries, type WidgetSummary } from '../widgets/core.js';
import { PageHeading } from '../components/ui';
import './widgets.css';
const themes = { sage: '#8ecab0', lavender: '#c4b5ef', clay: '#f0b495', blue: '#a5c9f5' } as const;
type Theme = keyof typeof themes;
type Size = 'small' | 'medium' | 'large';
export function WidgetCard({ item, size, mode, accent, onOpen }: { item: WidgetSummary; size: Size; mode: 'dark' | 'light'; accent: string; onOpen?: () => void }) {
  return <article className={'fw-card fw-'+size+' fw-'+mode} style={{'--fw-accent':accent} as React.CSSProperties}>
    <header><span>flow.</span><span>{item.title}</span></header>
    <div className="fw-main"><div className="fw-value">{item.primary}</div><div className="fw-caption">{item.secondary}</div></div>
    {item.percent !== undefined && <div className="fw-track"><span style={{width:item.percent+'%'}}/></div>}
    {item.trend && <div className="fw-trend">{item.trend.map(x=><div key={x.label}><i style={{height:Math.max(3,x.percent)+'%'}}/><small>{x.label}</small></div>)}</div>}
    {size !== 'small' && <ul>{item.rows.slice(0,size==='large'?5:2).map((r,i)=><li key={i}><span>{r.done===true?'✓ ':''}{r.text}</span><small>{r.detail}</small></li>)}</ul>}
    <button type="button" className="fw-open" onClick={onOpen} aria-label={'Ouvrir '+item.title}>Ouvrir <ExternalLink size={12}/></button>
  </article>;
}
const read = (scope:string) => {try{return JSON.parse(localStorage.getItem('flow-widget-style:'+scope)||'{}')}catch{return {}}};
export function WidgetStudio({ go }: { go: (p: import('../App').Page) => void }) {
 const {records,date,scope,syncStatus,pending,online}=useFlow();
 const [prefs,setPrefs]=useState(()=>read(scope));
 const size:Size=['small','medium','large'].includes(prefs.size)?prefs.size:'medium';
 const mode:'dark'|'light'=prefs.mode==='light'?'light':'dark';
 const theme:Theme=Object.hasOwn(themes,prefs.theme)?prefs.theme:'sage';
 const [filter,setFilter]=useState('');
 const [copied,setCopied]=useState('');
 const [share,setShare]=useState(()=>localStorage.getItem('flow-widget-share:'+scope)==='yes');
 const data=summaries(records,date,{status:online?syncStatus:'Hors ligne',detail:pending?pending+' en attente':'Sur cet appareil',at:new Date().toISOString()});
 function change(p:object){const next={...prefs,...p};setPrefs(next);localStorage.setItem('flow-widget-style:'+scope,JSON.stringify(next));}
 function toggleShare(){const next=!share;localStorage.setItem('flow-widget-share:'+scope,next?'yes':'no');setShare(next);window.dispatchEvent(new Event('flow-widget-consent'));}
 const param=(id:string)=>[id,mode,theme].join('|');
 async function copy(id:string){try{await navigator.clipboard.writeText(param(id));setCopied(id);}catch{setCopied('error');}}
 const base=import.meta.env.BASE_URL;
 return <>
  <PageHeading eyebrow="VOTRE QUOTIDIEN, EN UN COUP D’ŒIL" title="Widget Studio" description="Composez vos widgets. Les aperçus utilisent vos données locales."/>
  <section className="panel fw-controls">
   <h2><LayoutGrid size={20}/> Personnaliser</h2>
   <div className="fw-options">
    <label>Taille<select value={size} onChange={e=>change({size:e.target.value})}><option value="small">Petit</option><option value="medium">Moyen</option><option value="large">Grand</option></select></label>
    <label>Apparence<select value={mode} onChange={e=>change({mode:e.target.value})}><option value="dark">Sombre</option><option value="light">Clair</option></select></label>
    <label>Couleur<select value={theme} onChange={e=>change({theme:e.target.value})}><option value="sage">Sauge</option><option value="lavender">Lavande</option><option value="clay">Terracotta</option><option value="blue">Bleu</option></select></label>
    <label>Rechercher<input value={filter} onChange={e=>setFilter(e.target.value)} placeholder="Routine, repas…"/></label>
   </div>
   <p className="small-text muted">Ces préférences sont locales. Le paramètre à copier permet d’appliquer le même style dans Scriptable.</p>
  </section>
  <div className="fw-grid">{catalog.filter(x=>(x.title+' '+x.id).toLowerCase().includes(filter.toLowerCase())).map(x=><div key={x.id} className="fw-item">
   <WidgetCard item={data[x.id]} size={size} mode={mode} accent={themes[theme]} onOpen={()=>go(x.page as import('../App').Page)}/>
   <div className="fw-item-tools"><code>{param(x.id)}</code><button className="button small" onClick={()=>void copy(x.id)}>{copied===x.id?<><CheckCircle2 size={14}/> Copié</>:'Copier'}</button></div>
  </div>)}</div>
  {copied==='error' && <p role="status">Copiez le paramètre manuellement.</p>}
  <section className="panel fw-install"><h2><Smartphone size={20}/> iPhone & iPad</h2><p>Scriptable utilise son propre compte Flow et un cache local. Téléchargez le script, copiez-le dans Scriptable puis lancez-le une première fois pour vous connecter.</p><a className="button primary" href={base+'widgets/Flow.js'} download><Download size={16}/> Script Flow</a><a className="button" href={base+'widgets/guide.html'} target="_blank" rel="noreferrer">Guide d’installation</a></section>
  <section className="panel fw-install"><h2><Monitor size={20}/> Windows 11</h2><p>Le tableau de widgets Windows peut afficher un résumé local de Flow. Les valeurs sont masquées par défaut. Les fenêtres compactes permettent de cocher vos routines depuis le bureau.</p><label className="setting-toggle"><span>Autoriser les résumés personnels sur les widgets Windows (visibles à l’écran)</span><input type="checkbox" checked={share} onChange={toggleShare}/></label><p className="small-text muted">Le système peut conserver temporairement la dernière carte affichée. Désactivez ce partage avant de céder votre PC.</p><a className="button" href={base+'?widget=desktop'} target="_blank" rel="noreferrer">Ouvrir le tableau compact</a><a className="button" href={base+'widgets/guide.html'} target="_blank" rel="noreferrer">Guide Windows</a></section>
  <section className="panel"><h2>À venir</h2>{upcoming.map(x=><p key={x.id}><strong>{x.title}</strong> — {x.description}</p>)}</section>
 </>;
}
