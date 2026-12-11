// Pure, platform-independent widget summaries. No health records, account IDs or credentials.
export const catalog = [
  ["today","Aujourd’hui","accueil","sun","#497d66","Progression des routines"],
  ["routine","Mes routines","routines","checkmark.circle","#497d66","Habitudes prévues et leur état"],
  ["tasks","Mes tâches","taches","checklist","#426f9b","Priorités et tâches du jour"],
  ["fitness","Basket & sport","taches","figure.run","#ad6945","Tâches Basket et routines sportives"],
  ["streak","Régularité","routines","flame","#b47738","Jours planifiés entièrement respectés"],
  ["focus","Concentration","accueil","timer","#7c6ba6","Accès au minuteur de cinq minutes"],
  ["calendar","Échéances","taches","calendar","#426f9b","Tâches datées des sept prochains jours"],
  ["meals","Mes repas","repas","fork.knife","#98733b","Menu flexible de la semaine"],
  ["shopping","Mes courses","courses","cart","#497d66","Articles restant à acheter"],
  ["progress","Ma semaine","routines","chart.bar","#497d66","Progression des sept derniers jours"],
  ["quick","Capture rapide","taches","plus.circle","#7c6ba6","Ajouter une tâche"],
  ["sync","Synchronisation","reglages","arrow.triangle.2.circlepath","#426f9b","État de la copie disponible"],
  ["inventory","Mon placard","courses","shippingbox","#98733b","Stock et dates limites"],
  ["recipes","Mes favoris","repas","heart","#ad6945","Recettes favorites"],
  ["next","Prochain petit pas","routines","arrow.right.circle","#497d66","Première routine non terminée"],
].map(([id,title,page,icon,accent,description])=>({id,title,page,icon,accent,description}));
export const upcoming = [
 {id:"water",title:"Hydratation",description:"Un suivi d’eau synchronisé reste à développer."},
 {id:"sleep",title:"Sommeil",description:"Le modèle actuel ne contient aucune durée de sommeil."},
 {id:"finance",title:"Budget",description:"Un module finances reste à développer."},
 {id:"challenge",title:"Défis sportifs",description:"Le module de défis et de séances reste à intégrer."}
];
export function widgetDay(now=new Date()){
  try {const p=new Intl.DateTimeFormat("en-CA",{timeZone:"Europe/Ljubljana",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(now);const g=t=>p.find(x=>x.type===t)?.value;return g("year")+"-"+g("month")+"-"+g("day");}
  catch {return [now.getFullYear(),String(now.getMonth()+1).padStart(2,"0"),String(now.getDate()).padStart(2,"0")].join("-");}
}
export function shift(day,n){const d=new Date(day+"T12:00:00Z");d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);}
const dow=day=>new Date(day+"T12:00:00Z").getUTCDay();
const active=(records,kind)=>records.filter(r=>r.kind===kind&&!r.deleted&&r.data);
const short=s=>String(s??"").slice(0,160);
const isDue=(r,d)=>r.data.created<=d&&Array.isArray(r.data.days)&&r.data.days.includes(dow(d));
const checked=(checks,id,d)=>checks.some(r=>r.data.habitId===id&&r.data.date===d&&r.data.done===true);
const isDone=(r,d)=>r.data.repeat==="none"?(r.data.doneDates??[]).length>0:(r.data.doneDates??[]).includes(d);
const taskDue=(r,d)=>{const a=r.data;if(a.created>d)return false;if(a.repeat==="none")return !a.due||a.due<=d;const start=a.due||a.created;return d>=start&&(a.repeat==="daily"||dow(start)===dow(d));};
const prio={Haute:0,Normale:1,Douce:2};
const row=(text,detail="",done)=>({text:short(text),detail:short(detail),...(typeof done==="boolean"?{done}:{})});
export function summaries(records,date,context={}){
 const habits=active(records,"habit"),checks=active(records,"check"),tasks=active(records,"task"),meals=active(records,"meal"),shop=active(records,"shopping"),inventory=active(records,"inventory"),recipes=active(records,"recipe");
 const due=habits.filter(h=>isDue(h,date)),done=due.filter(h=>checked(checks,h.id,date)),pending=due.filter(h=>!checked(checks,h.id,date));
 const dueTasks=tasks.filter(t=>taskDue(t,date)&&!isDone(t,date)).sort((a,b)=>(prio[a.data.priority]??1)-(prio[b.data.priority]??1));
 const week=shift(date,-((dow(date)+6)%7)),planned=meals.filter(m=>m.data.week===week&&m.data.status==="planned"),buy=shop.filter(s=>!s.data.checked);
 const weekTrend=Array.from({length:7},(_,i)=>{const d=shift(date,i-6),h=habits.filter(x=>isDue(x,d)),n=h.filter(x=>checked(checks,x.id,d)).length;return {label:d.slice(8),percent:h.length?Math.round(n*100/h.length):0,total:h.length,done:n};});
 const p=due.length?Math.round(done.length*100/due.length):0;
 let streak=0;for(let i=due.length&&done.length===due.length?0:1;i<91;i++){const d=shift(date,-i),h=habits.filter(x=>isDue(x,d));if(!h.length)continue;if(!h.every(x=>checked(checks,x.id,d)))break;streak++;}
 const upcomingTasks=tasks.filter(t=>t.data.due&&t.data.due>=date&&t.data.due<=shift(date,6)&&!isDone(t,t.data.due)).sort((a,b)=>a.data.due.localeCompare(b.data.due));
 const sports=tasks.filter(t=>t.data.category==="Basket"&&taskDue(t,date)),sportHabits=due.filter(h=>/sport|basket|fitness|posture|muscu|entraînement/i.test(h.data.title));
 const sportTotal=sports.length+sportHabits.length,sportDone=sports.filter(t=>isDone(t,date)).length+sportHabits.filter(h=>checked(checks,h.id,date)).length;
 const exp=inventory.filter(x=>x.data.expires&&x.data.expires<=shift(date,7)).sort((a,b)=>a.data.expires.localeCompare(b.data.expires));
 const favorites=recipes.filter(x=>x.data.favorite);
 const common=(primary,secondary,rows=[],extra={})=>({primary:short(primary),secondary:short(secondary),rows:rows.slice(0,8),...extra});
 const data={
 today:common(p+" %",due.length?done.length+" / "+due.length+" routines":"Aucune routine prévue", [row(dueTasks.length+" tâche(s) à faire"),row(planned.length+" repas à choisir")],{percent:p}),
 routine:common(done.length+" / "+due.length,"Routines du jour",due.map(h=>row(h.data.title,h.data.period,checked(checks,h.id,date))),{percent:p}),
 tasks:common(String(dueTasks.length),"À faire aujourd’hui",dueTasks.map(t=>row(t.data.title,t.data.priority,false))),
 fitness:common(String(sportDone)+" / "+sportTotal,"Activités réalisées", [...sports.map(t=>row(t.data.title,"Basket",isDone(t,date))),...sportHabits.map(h=>row(h.data.title,"Routine",checked(checks,h.id,date)))],{percent:sportTotal?Math.round(sportDone*100/sportTotal):0}),
 streak:common(String(streak)+" j","Jours planifiés réussis", [row("Sans pression : les jours sans routine ne comptent pas.")],{trend:weekTrend}),
 focus:common("05:00","Une petite session de concentration",[row("Ouvrir Flow pour démarrer le minuteur.")]),
 calendar:common(String(upcomingTasks.length),"Échéances dans les 7 jours",upcomingTasks.map(t=>row(t.data.title,t.data.due.slice(8)+"/"+t.data.due.slice(5,7)))),
 meals:common(String(planned.length),"Repas à choisir cette semaine",planned.map(m=>row(m.data.title,m.data.date||"Flexible"))),
 shopping:common(String(buy.length),"Articles à acheter",buy.map(s=>row(s.data.name,s.data.quantity+" "+s.data.unit,false))),
 progress:common(weekTrend.reduce((n,x)=>n+x.done,0)+" gestes","Sur les 7 derniers jours",weekTrend.map(x=>row(x.label,x.done+"/"+x.total)),{trend:weekTrend}),
 quick:common("＋","Une idée, une tâche",[row("Ouvrir Flow pour la noter.")]),
 sync:common(context.status||"Copie disponible",context.detail||"Dernière lecture", [row(context.at?String(context.at).slice(0,16).replace("T"," "):"Ouvrir Flow pour actualiser")]),
 inventory:common(String(inventory.length),"Produits dans le placard",exp.length?exp.map(x=>row(x.data.name,(x.data.expires<date?"Date dépassée · ":"À vérifier · ")+x.data.expires)): [row("Aucune date limite signalée dans les 7 jours.")]),
 recipes:common(String(favorites.length),"Recettes favorites",favorites.map(x=>row(x.data.title,x.data.minutes+" min"))),
 next:common(pending[0]?.data.title||"Un moment pour vous",pending.length?"Prochaine routine":"Aucune routine restante",pending.slice(1).map(h=>row(h.data.title,h.data.period)))
 };
 return Object.fromEntries(catalog.map(c=>[c.id,{...c,...data[c.id]}]));
}
export function replayWidgetEvents(events){
 const winners=new Map();
 for(const e of events){if(!e||!e.entity_id||!e.event_id||!Number.isSafeInteger(Number(e.logical_clock)))continue;
 const old=winners.get(e.entity_id);if(old&&(Number(old.logical_clock)>Number(e.logical_clock)||(Number(old.logical_clock)===Number(e.logical_clock)&&old.event_id.localeCompare(e.event_id)>=0)))continue;
 winners.set(e.entity_id,e);
 }
 return [...winners.values()].filter(e=>e.operation==="put"&&e.payload&&typeof e.payload==="object"&&!["health","wellbeing"].includes(e.entity_type)).map(e=>({id:e.entity_id,kind:e.entity_type,data:e.payload,deleted:false}));
}
