// Flow Scriptable companion. Bundled at build time with the shared widget model.
// Read-only cloud client; all edits go through Flow. Never store a password or service key.
const API="https://owbqnzbdqmxbdrpxjizg.supabase.co";
const PUBLIC_KEY="sb_publishable_2am1Efxd22oPbgJmeCJJ7w_MgjnzThw";
const FLOW="https://cocorentino.github.io/flow/";
const SESSION="flow.widgets.session.v1", SNAP="flow.widgets.snapshot.v1";
const accents={sage:"#8ecab0",lavender:"#c4b5ef",clay:"#f0b495",blue:"#a5c9f5"};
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
function add(parent,str,size,color,bold=false){const t=parent.addText(String(str));t.font=bold?Font.boldSystemFont(size):Font.systemFont(size);t.textColor=new Color(color);t.lineLimit=2;t.minimumScaleFactor=.65;return t;}
function render(snapshot,id,mode,theme,stale){
 const item=snapshot?.items?.[id],meta=catalog.find(c=>c.id===id)||catalog[0],w=new ListWidget(),dark=mode!=="light",bg=dark?"#17251e":"#f6f8f2",fg=dark?"#f1f8f3":"#183a2b",muted=dark?"#aebeb2":"#60796b",accent=dark?(accents[theme]||accents.sage):meta.accent;
 w.backgroundColor=new Color(bg);w.setPadding(13,13,13,13);w.refreshAfterDate=new Date(Date.now()+20*60000);w.url=FLOW+"?page="+meta.page;
 const h=w.addStack();add(h,"flow.",15,accent,true);h.addSpacer();add(h,meta.title,10,muted,true);
 w.addSpacer(9);
 if(!item){add(w,"Connexion",18,fg,true);w.addSpacer(5);add(w,"Ouvrez Scriptable pour connecter Flow.",11,muted);w.url="scriptable:///run?scriptName="+encodeURIComponent(Script.name());return w;}
 add(w,item.primary,config.widgetFamily==="small"?24:29,fg,true);add(w,item.secondary,11,muted);
 if(item.percent!==undefined){w.addSpacer(5);const width=110,ctx=new DrawContext();ctx.size=new Size(width,6);ctx.opaque=false;ctx.setFillColor(new Color(dark?"#3a4b41":"#dce4da"));ctx.fillRect(new Rect(0,0,width,6));ctx.setFillColor(new Color(accent));ctx.fillRect(new Rect(0,0,Math.max(0,Math.min(width,width*item.percent/100)),6));const im=w.addImage(ctx.getImage());im.imageSize=new Size(width,6);}
 if(item.trend&&config.widgetFamily!=="small"){w.addSpacer(5);const ctx=new DrawContext();ctx.size=new Size(140,32);ctx.opaque=false;item.trend.forEach((v,i)=>{const ht=Math.max(2,Math.round(v.percent*.3));ctx.setFillColor(new Color(accent));ctx.fillRect(new Rect(i*20+3,32-ht,12,ht));});w.addImage(ctx.getImage()).imageSize=new Size(140,32);}
 const max=config.widgetFamily==="small"?1:config.widgetFamily==="large"||config.widgetFamily==="extraLarge"?5:2;
 for(const row of item.rows.slice(0,max)){w.addSpacer(5);const r=w.addStack();add(r,(row.done===true?"✓ ":"")+row.text,11,fg);if(row.detail&&config.widgetFamily!=="small"){r.addSpacer();add(r,row.detail,9,muted);}}
 w.addSpacer();add(w,stale?"Copie · "+snapshot.at.slice(0,16).replace("T"," "):"Mis à jour · "+snapshot.at.slice(11,16)+" UTC",9,muted);
 return w;
}
async function menu(){const a=new Alert();a.title="Flow Widgets";a.message="Choisissez une action. Les widgets ouvrent Flow pour modifier les données.";a.addAction(read(SESSION)?"Actualiser et prévisualiser":"Se connecter");a.addAction("Changer de compte");a.addDestructiveAction("Déconnecter et effacer le cache");a.addCancelAction("Fermer");const n=await a.presentSheet();if(n===2){clear();return false;}if(n===1){clear();return await signIn();}if(n===0&&!read(SESSION))return await signIn();return n===0;}
async function main(){const parts=String(args.widgetParameter||"today|dark|sage").split("|"),id=catalog.some(c=>c.id===parts[0])?parts[0]:"today",mode=parts[1]==="light"?"light":"dark",theme=parts[2]||"sage";
 if(!config.runsInWidget){try{if(!await menu())return;}catch{const a=new Alert();a.title="Connexion impossible";a.message="Vérifiez votre compte et Internet.";a.addAction("OK");await a.presentAlert();return;}}
 let snap=null,stale=false;try{snap=await fetchSnapshot();}catch(e){if(e.status===401||e.status===403)clear();const s=read(SESSION),c=read(SNAP);if(s&&c?.uid===s.uid){snap=c;stale=true;}}
 const w=render(snap,id,mode,theme,stale);if(config.runsInWidget)Script.setWidget(w);else await w.presentMedium();
}
await main();Script.complete();
