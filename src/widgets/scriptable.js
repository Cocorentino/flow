// Flow Scriptable companion. Bundled at build time with the shared widget model.
// Read-only cloud client; all edits go through Flow. Never store a password or service key.
const API="https://owbqnzbdqmxbdrpxjizg.supabase.co";
const PUBLIC_KEY="sb_publishable_2am1Efxd22oPbgJmeCJJ7w_MgjnzThw";
const FLOW="https://cocorentino.github.io/flow/";
const SESSION="flow.widgets.session.v1", SNAP="flow.widgets.snapshot.v1";
function read(key){try{return Keychain.contains(key)?JSON.parse(Keychain.get(key)):null;}catch{return null;}}
function write(key,obj){Keychain.set(key,JSON.stringify(obj));}
function clear(){for(const k of [SESSION,SNAP])if(Keychain.contains(k))Keychain.remove(k);}
async function request(path,{method="GET",token,body,range}={}){
 const r=new Request(API+path);r.method=method;r.timeoutInterval=10;
 r.headers={apikey:PUBLIC_KEY,Accept:"application/json",...(token?{Authorization:"Bearer "+token}:{}),...(body?{"Content-Type":"application/json"}:{}),...(range?{Range:range,"Range-Unit":"items"}:{})};
 if(body)r.body=JSON.stringify(body);
 const res=await r.loadJSON();const status=r.response.statusCode;
 if(status<200||status>=300){const e=new Error("HTTP "+status);e.status=status;throw e;}return res;
}
async function authGrant(grant,body){const r=await request("/auth/v1/token?grant_type="+grant,{method:"POST",body});
 if(!r.access_token||!r.refresh_token||!r.user?.id)throw new Error("Session invalide");
 const s={access:r.access_token,refresh:r.refresh_token,uid:r.user.id,expires:Date.now()+Number(r.expires_in||3600)*1000};write(SESSION,s);return s;
}
async function signIn(){const a=new Alert();a.title="Connexion Flow";a.message="Même compte que votre application. Le mot de passe n’est pas enregistré.";a.addTextField("Adresse e-mail");a.addSecureTextField("Mot de passe");a.addAction("Se connecter");a.addCancelAction("Annuler");if(await a.presentAlert()!==0)return false;
 clear();await authGrant("password",{email:a.textFieldValue(0).trim(),password:a.textFieldValue(1)});return true;}
async function currentSession(){let s=read(SESSION);if(!s)return null;if(s.expires<Date.now()+60000){try{const renewed=await authGrant("refresh_token",{refresh_token:s.refresh});if(renewed.uid!==s.uid){clear();throw new Error("Compte différent");}s=renewed;}catch(e){if(e.status===400||e.status===401||e.status===403)clear();throw e;}}return s;}
async function fetchSnapshot(){const s=await currentSession();if(!s)throw new Error("Connexion nécessaire");
 const events=[];let offset=0;
 for(let page=0;page<100;page++){const rows=await request("/rest/v1/flow_sync_events?select=event_id,entity_type,entity_id,operation,payload,logical_clock,received_at&user_id=eq."+encodeURIComponent(s.uid)+"&entity_type=not.in.(health,wellbeing)&order=received_at.asc,event_id.asc",{token:s.access,range:offset+"-"+(offset+499)});
 if(!Array.isArray(rows))throw new Error("Réponse inattendue");events.push(...rows);if(rows.length<500){const date=widgetDay();const at=new Date().toISOString();const result={uid:s.uid,date,at,items:summaries(replayWidgetEvents(events),date,{status:"Cloud à jour",detail:"Dernière lecture",at})};write(SNAP,result);return result;}offset+=rows.length;}
 throw new Error("Historique trop grand pour ce widget");
}
// Flow V2 — family-aware compositions, no generic repeated card.
function textV(parent,value,size,color,weight="regular",align="left",lines=1){
 const t=parent.addText(String(value??""));t.font=weight==="bold"?Font.boldSystemFont(size):weight==="medium"?Font.mediumSystemFont(size):Font.systemFont(size);
 t.textColor=new Color(color);t.lineLimit=lines;t.minimumScaleFactor=.65;
 if(align==="center")t.centerAlignText();else if(align==="right")t.rightAlignText();return t;
}
function iconV(parent,name,size,color){
 try{const sf=SFSymbol.named(name)||SFSymbol.named("circle");sf.applyFont(Font.mediumSystemFont(size));const img=parent.addImage(sf.image);img.imageSize=new Size(size,size);img.tintColor=new Color(color);return img;}catch{return null;}
}
function centerV(parent,fn){const row=parent.addStack();row.centerAlignContent();row.addSpacer();fn(row);row.addSpacer();return row;}
function ringV(parent,percent,value,v,size){
 const ctx=new DrawContext();ctx.size=new Size(size,size);ctx.opaque=false;ctx.respectScreenScale=true;
 const radius=size*.41,c=size/2,width=size*.087;
 ctx.setStrokeColor(new Color(v.foreground,.13));ctx.setLineWidth(width);ctx.strokeEllipse(new Rect(c-radius,c-radius,radius*2,radius*2));
 const n=Math.max(0,Math.min(100,Number(percent)||0));
 if(n>0){const path=new Path(),points=[];for(let i=0;i<=Math.max(1,Math.ceil(n*2));i++){const angle=-Math.PI/2+2*Math.PI*n/100*i/Math.max(1,Math.ceil(n*2));points.push(new Point(c+radius*Math.cos(angle),c+radius*Math.sin(angle)));}
 path.addLines(points);ctx.addPath(path);ctx.setStrokeColor(new Color(v.color));ctx.setLineWidth(width);ctx.strokePath();ctx.setFillColor(new Color(v.color));for(const p of [points[0],points[points.length-1]])ctx.fillEllipse(new Rect(p.x-width/2,p.y-width/2,width,width));}
 ctx.setFont(Font.boldSystemFont(size*(String(value).replace(/\s/g,"").length>4?.18:.25)));ctx.setTextColor(new Color(v.foreground));ctx.setTextAlignedCenter();ctx.drawTextInRect(String(value).replace(/\s/g,""),new Rect(0,size*.35,size,size*.36));
 const im=parent.addImage(ctx.getImage());im.imageSize=new Size(size,size);
}
function chartV(parent,trend,v,width,height){
 const ctx=new DrawContext();ctx.size=new Size(width,height);ctx.opaque=false;ctx.respectScreenScale=true;
 const columns=(trend||[]).slice(-7);const step=width/7,bar=step*.55,baseline=height-15;
 columns.forEach((p,i)=>{const x=i*step+(step-bar)/2;const h=Math.max(2,Math.min(100,p.percent||0)*baseline/100);
 ctx.setFillColor(new Color(v.foreground,.10));ctx.fillRect(new Rect(x,0,bar,baseline));
 ctx.setFillColor(new Color(v.color,i===columns.length-1?1:.64));const path=new Path();path.addRoundedRect(new Rect(x,baseline-h,bar,h),Math.min(4,h/2),Math.min(4,h/2));ctx.addPath(path);ctx.fillPath();
 ctx.setTextColor(new Color(v.muted));ctx.setFont(Font.mediumSystemFont(9));ctx.setTextAlignedCenter();ctx.drawTextInRect(String(p.label||""),new Rect(i*step,baseline+3,step,12));});
 const im=parent.addImage(ctx.getImage());im.imageSize=new Size(width,height);
}
function listV(parent,rows,v,max,kind){
 for(const r of rows.slice(0,max)){
  const s=parent.addStack();s.centerAlignContent();
  if(kind==="calendar"){const d=s.addStack();d.cornerRadius=7;d.backgroundColor=new Color(v.color,.15);d.setPadding(3,5,3,5);textV(d,r.detail||"—",10,v.color,"bold");}
  else {const symbol=kind==="shopping"?"circle":kind==="priority"?"circle.fill":kind==="favorites"?"heart.fill":kind==="stock"?"shippingbox":r.done===true?"checkmark.circle.fill":"circle";iconV(s,symbol,13,kind==="priority"&&r.detail==="Haute"?"#ef856e":r.done===false&&kind==="checklist"?v.muted:v.color);}
  s.addSpacer(6);textV(s,r.text,12,r.done===true?v.muted:v.foreground,r.done===true?"regular":"medium","left",1);
  if(r.detail&&kind!=="calendar"){s.addSpacer();textV(s,r.detail,9,v.muted,"regular","right",1);}
  parent.addSpacer(4);
 }
}
function emptyV(parent,word,v){parent.addSpacer(4);textV(parent,word,12,v.muted,"regular","center",2);}
function render(snapshot,id,mode,theme,stale,familyOverride){
 const item=snapshot?.items?.[id],meta=catalog.find(c=>c.id===id)||catalog[0],w=new ListWidget();
 const family=familyOverride||config.widgetFamily||"medium",small=family==="small",large=family==="large"||family==="extraLarge";
 const actualMode=mode==="auto"?(Device.isUsingDarkAppearance()?"dark":"light"):mode;
 const v=widgetVisual(id,actualMode,theme),limits=widgetFamilyLimits(family);
 const grad=new LinearGradient();grad.startPoint=new Point(0,0);grad.endPoint=new Point(1,1);grad.colors=[new Color(v.background),new Color(actualMode==="light"?"#ffffff":"#10151c")];grad.locations=[0,1];w.backgroundGradient=grad;
 w.setPadding(small?12:15,small?12:16,small?11:13,small?12:16);
 w.refreshAfterDate=new Date(Date.now()+20*60000);w.url=FLOW+"?page="+meta.page+(id==="quick"?"&capture=1":id==="focus"?"&focus=1":"");
 const h=w.addStack();h.centerAlignContent();iconV(h,v.symbol,13,v.color);h.addSpacer(5);textV(h,v.label,11,v.color,"bold");h.addSpacer();if(!small)textV(h,"flow.",12,v.muted,"bold");
 w.addSpacer(small?4:8);
 if(!item){w.addSpacer();centerV(w,s=>iconV(s,"lock.shield",28,v.color));centerV(w,s=>textV(s,"Connexion",18,v.foreground,"bold"));centerV(w,s=>textV(s,"Ouvrir Scriptable",11,v.muted));w.addSpacer();w.url="scriptable:///run?scriptName="+encodeURIComponent(Script.name());return w;}
 const hero=(parent,val=item.primary,sub=item.secondary,sz=limits.hero)=>{textV(parent,val,sz,v.foreground,"bold","center",2);parent.addSpacer(2);textV(parent,sub,11,v.muted,"medium","center",2);};
 const rows=item.rows||[];
 const centeredHero=(symbol,val,sub)=>{w.addSpacer();centerV(w,s=>iconV(s,symbol,small?25:large?48:32,v.color));w.addSpacer(3);hero(w,val,sub,small&&String(val).length>10?19:limits.hero);w.addSpacer();};
 function vertical(p){const a=p.addStack();a.layoutVertically();a.centerAlignContent();return a;}
 function twoColumn(buildLeft,buildRight){const body=w.addStack();body.centerAlignContent();const left=vertical(body);buildLeft(left);body.addSpacer(14);const right=vertical(body);buildRight(right);}
 switch(id){
 case "today":
  if(small){centerV(w,s=>ringV(s,item.percent,item.primary,v,86));centerV(w,s=>textV(s,item.secondary,10,v.muted,"medium","center"));w.addSpacer();}
  else {twoColumn(l=>ringV(l,item.percent,item.primary,v,large?135:96),r=>{textV(r,item.secondary,16,v.foreground,"bold","left",2);r.addSpacer(5);for(const row of rows.slice(0,2)){textV(r,row.text,12,v.muted,"regular","left",2);r.addSpacer(4);}});w.addSpacer();}
  break;
 case "routine":
  if(small){textV(w,item.primary,25,v.foreground,"bold");w.addSpacer(4);if(rows.length)listV(w,rows,v,2,"checklist");else emptyV(w,"Aucune routine prévue",v);}
  else {const head=w.addStack();textV(head,item.primary,24,v.foreground,"bold");head.addSpacer();textV(head,item.secondary,11,v.muted,"medium");w.addSpacer(6);if(rows.length)listV(w,rows,v,large?6:3,"checklist");else emptyV(w,"Aucune routine prévue",v);}
  w.addSpacer();break;
 case "tasks":
  textV(w,item.primary,small?27:33,v.foreground,"bold");textV(w,"À faire",11,v.muted,"medium");w.addSpacer(5);
  if(rows.length)listV(w,rows,v,small?1:large?5:2,"priority");else emptyV(w,"Tout est à jour",v);w.addSpacer();break;
 case "fitness":
  if(small){centerV(w,s=>ringV(s,item.percent,item.primary,v,80));centerV(w,s=>textV(s,item.secondary,10,v.muted,"medium","center"));w.addSpacer();}
  else{twoColumn(l=>ringV(l,item.percent,item.primary,v,large?132:94),r=>{textV(r,item.secondary,15,v.foreground,"bold","left",2);r.addSpacer(5);if(rows.length)listV(r,rows,v,large?5:2,"checklist");else emptyV(r,"Aucune activité prévue",v);});w.addSpacer();}
  break;
 case "streak":centeredHero("flame.fill",item.primary,"Jours réussis");if(large&&item.trend)centerV(w,s=>chartV(s,item.trend,v,190,75));break;
 case "focus":
  w.addSpacer();centerV(w,s=>textV(s,"05:00",small?35:large?65:46,v.foreground,"bold","center"));centerV(w,s=>textV(s,"Un moment pour vous",11,v.muted,"medium","center"));w.addSpacer(5);
  centerV(w,s=>{const b=s.addStack();b.cornerRadius=16;b.backgroundColor=new Color(v.color,.16);b.setPadding(6,12,6,12);iconV(b,"play.fill",10,v.color);b.addSpacer(4);textV(b,"Ouvrir le minuteur",10,v.color,"medium");});w.addSpacer();break;
 case "calendar":
  textV(w,item.primary,small?25:31,v.foreground,"bold");textV(w,"Dans les 7 jours",11,v.muted,"medium");w.addSpacer(5);if(rows.length)listV(w,rows,v,small?1:large?6:2,"calendar");else emptyV(w,"Aucune échéance",v);w.addSpacer();break;
 case "meals":
  if(small){centerV(w,s=>iconV(s,"fork.knife",28,v.color));w.addSpacer(5);textV(w,rows[0]?.text||"Menu à composer",19,v.foreground,"bold","center",2);centerV(w,s=>textV(s,item.primary+" à choisir",10,v.muted,"medium"));w.addSpacer();}
  else{twoColumn(l=>{iconV(l,"fork.knife",large?55:38,v.color);textV(l,item.primary+" repas",22,v.foreground,"bold");},r=>{textV(r,rows[0]?.text||"Menu à composer",large?26:19,v.foreground,"bold","left",2);r.addSpacer(4);if(rows.length>1)listV(r,rows.slice(1),v,large?4:1,"meal");else textV(r,"Menu de la semaine",11,v.muted);});w.addSpacer();}
  break;
 case "shopping":
  textV(w,item.primary,small?26:32,v.foreground,"bold");textV(w,"À acheter",11,v.muted);w.addSpacer(5);if(rows.length)listV(w,rows,v,small?1:large?6:3,"shopping");else emptyV(w,"Liste terminée",v);w.addSpacer();break;
 case "progress":
  textV(w,item.primary,small?22:30,v.foreground,"bold");textV(w,"7 derniers jours",11,v.muted);w.addSpacer(5);centerV(w,s=>chartV(s,item.trend,v,small?119:large?250:210,small?46:large?120:57));w.addSpacer();break;
 case "quick":
  w.addSpacer();centerV(w,s=>{const b=s.addStack();b.cornerRadius=small?25:35;b.size=new Size(small?50:large?76:60,small?50:large?76:60);b.backgroundColor=new Color(v.color,.20);b.centerAlignContent();b.addSpacer();iconV(b,"plus",small?28:40,v.color);b.addSpacer();});w.addSpacer(5);centerV(w,s=>textV(s,"Nouvelle tâche",small?15:19,v.foreground,"bold"));w.addSpacer();break;
 case "sync":centeredHero(stale?"icloud.slash":"cloud.fill",stale?"Copie locale":"À jour",stale?"Dernière copie disponible":"Dernière lecture cloud");break;
 case "inventory":
  textV(w,item.primary,small?28:34,v.foreground,"bold");textV(w,"Produits en stock",11,v.muted);w.addSpacer(6);listV(w,rows,v,small?1:large?5:2,"stock");w.addSpacer();break;
 case "recipes":
  if(small){centeredHero("heart.fill",item.primary,"Recettes favorites");}
  else{twoColumn(l=>{iconV(l,"heart.fill",large?55:38,v.color);hero(l,item.primary,"Favoris",30);},r=>{if(rows.length)listV(r,rows,v,large?5:3,"favorites");else emptyV(r,"Pas encore de favoris",v);});w.addSpacer();}
  break;
 case "next":
  w.addSpacer();centerV(w,s=>iconV(s,"arrow.right.circle.fill",small?28:42,v.color));w.addSpacer(5);textV(w,item.primary,small?18:large?36:24,v.foreground,"bold","center",2);centerV(w,s=>textV(s,item.secondary,10,v.muted,"medium","center"));w.addSpacer();break;
 default:hero(w);
 }
 const at=localWidgetTime(snapshot.at);if(at){textV(w,(stale?"Copie · "+String(snapshot.date||"")+" · ":"Actualisé · ")+at,9,v.muted,"regular","center",1);}
 return w;
}
async function menu(){const a=new Alert();a.title="Flow Widgets";a.message="Choisissez une action. Les widgets ouvrent Flow pour modifier les données.";a.addAction(read(SESSION)?"Actualiser et prévisualiser":"Se connecter");a.addAction("Changer de compte");a.addDestructiveAction("Déconnecter et effacer le cache");a.addCancelAction("Fermer");const n=await a.presentSheet();if(n===2){clear();return false;}if(n===1){clear();return await signIn();}if(n===0&&!read(SESSION))return await signIn();return n===0;}
async function main(){const parts=String(args.widgetParameter||"today|dark|sage").split("|"),id=catalog.some(c=>c.id===parts[0])?parts[0]:"today",mode=["light","dark","auto"].includes(parts[1])?parts[1]:"dark",theme=parts[2]||"auto";
 if(!config.runsInWidget){try{if(!await menu())return;}catch{const a=new Alert();a.title="Connexion impossible";a.message="Vérifiez votre compte et Internet.";a.addAction("OK");await a.presentAlert();return;}}
 let snap=null,stale=false;try{snap=await fetchSnapshot();}catch(e){if(e.status===401||e.status===403)clear();const s=read(SESSION),c=read(SNAP);if(s&&c?.uid===s.uid){snap=c;stale=true;}}
 if(config.runsInWidget){Script.setWidget(render(snap,id,mode,theme,stale));}else{const a=new Alert();a.title='Aperçu Flow V2';for(const c of catalog)a.addAction(c.title);a.addCancelAction('Fermer');const n=await a.presentSheet();if(n<0)return;const b=new Alert();b.title='Taille';b.addAction('Petit');b.addAction('Moyen');b.addAction('Grand');b.addCancelAction('Fermer');const f=await b.presentAlert();if(f<0)return;const family=['small','medium','large'][f];const w=render(snap,catalog[n].id,mode,theme,stale,family);if(f===0)await w.presentSmall();else if(f===1)await w.presentMedium();else await w.presentLarge();}
}
await main();Script.complete();
