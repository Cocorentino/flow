// Windows Widgets Board bridge. Only explicit, minimized snapshots are stored locally.
const FLOW_WIDGET_CACHE='flowwidget-private-v1';
const FLOW_WIDGET_IDS=['today','routine','tasks','fitness','streak','focus','calendar','meals','shopping','progress','quick','sync','inventory','recipes','next'];
const FLOW_WIDGET_PAGES={today:'accueil',routine:'routines',tasks:'taches',fitness:'taches',streak:'routines',focus:'accueil',calendar:'taches',meals:'repas',shopping:'courses',progress:'routines',quick:'taches',sync:'reglages',inventory:'courses',recipes:'repas',next:'routines'};
const flowSnapshotKey=new URL(BASE+'widgets/.private-snapshot',self.location.origin).href;
let flowWidgetQueue=Promise.resolve();
async function widgetAsset(id,suffix){const path=BASE+'widgets/'+id+suffix;const c=await caches.open(CACHE);const r=await c.match(path)||await fetch(path);if(!r.ok)throw Error('Widget asset');return r.text();}
async function getWidgetSnapshot(){const c=await caches.open(FLOW_WIDGET_CACHE),r=await c.match(flowSnapshotKey);return r?await r.json():null;}
async function setWidgetSnapshot(snapshot){const c=await caches.open(FLOW_WIDGET_CACHE);if(!snapshot){await c.delete(flowSnapshotKey);return;}await c.put(flowSnapshotKey,new Response(JSON.stringify(snapshot),{headers:{'Content-Type':'application/json','Cache-Control':'no-store'}}));}
async function renderFlowWidget(id,snapshot){
 if(!FLOW_WIDGET_IDS.includes(id)||!self.widgets)return;
 const widget=await self.widgets.getByTag('flow-'+id);if(!widget||!widget.instances?.length)return;
 const template=await widgetAsset(id,'.json');let data=await widgetAsset(id,'-empty.json');
 const item=snapshot?.items?.[id];if(item&&typeof snapshot.at==='string'){
  const age=Date.now()-Date.parse(snapshot.at);
  if(Number.isFinite(age)&&age>=0&&age<86400000){
   const lines=(item.rows||[]).slice(0,2).map(r=>(r.done===true?'✓ ':'')+(String(r.text||'')+(r.detail?' · '+r.detail:'')).slice(0,100));
   data=JSON.stringify({primary:String(item.primary).slice(0,120),secondary:String(item.secondary).slice(0,120),line1:lines[0]||'',line2:lines[1]||'',trend:(item.trend||[]).map(r=>'▁▂▃▄▅▆▇█'[Math.max(0,Math.min(7,Math.round((r.percent||0)*7/100)))]).join(' '),stamp:'Copie locale · '+new Date(snapshot.at).toLocaleString('fr-FR',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'})});
  }
 }
 await self.widgets.updateByTag('flow-'+id,{template,data});
}
async function updateFlowWidgets(snapshot){if(!self.widgets)return;await Promise.allSettled(FLOW_WIDGET_IDS.map(id=>renderFlowWidget(id,snapshot)));}
function enqueueWidgets(fn){const next=flowWidgetQueue.catch(()=>{}).then(fn);flowWidgetQueue=next.catch(()=>{});return next;}
self.addEventListener('message',e=>{
 if(e.data?.type!=='FLOW_WIDGET_SNAPSHOT')return;
 const client=e.source; if(!client?.url||!client.url.startsWith(new URL(BASE,self.location.origin).href))return;
 e.waitUntil(enqueueWidgets(async()=>{await setWidgetSnapshot(e.data.snapshot||null);await updateFlowWidgets(e.data.snapshot||null);}));
});
for(const event of ['widgetinstall','widgetresume'])self.addEventListener(event,e=>{const id=e.widget?.definition?.tag?.replace(/^flow-/,'');if(id)e.waitUntil(enqueueWidgets(async()=>renderFlowWidget(id,await getWidgetSnapshot())));});
self.addEventListener('activate',e=>e.waitUntil(enqueueWidgets(async()=>updateFlowWidgets(await getWidgetSnapshot()))));
self.addEventListener('widgetclick',e=>{const id=String(e.action||'').startsWith('open:')?String(e.action).slice(5):'';if(!FLOW_WIDGET_IDS.includes(id))return;e.waitUntil(self.clients.openWindow(new URL(BASE+'?page='+FLOW_WIDGET_PAGES[id]+(id==='quick'?'&capture=1':id==='focus'?'&focus=1':''),self.location.origin).href));});
