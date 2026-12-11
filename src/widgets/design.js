// Shared visual direction. No account data or platform APIs.
export const widgetStyles={
 today:{layout:"ring",symbol:"sun.max.fill",label:"Aujourd’hui",dark:"#172b25",light:"#eaf6ed",accent:"#a1edbd",ink:"#276a46"},
 routine:{layout:"checklist",symbol:"checkmark.circle.fill",label:"Routines",dark:"#202b26",light:"#edf3ee",accent:"#a3dfbd",ink:"#32704e"},
 tasks:{layout:"priority",symbol:"list.bullet",label:"Tâches",dark:"#1c293c",light:"#eaf1fc",accent:"#a4c9ff",ink:"#315c9b"},
 fitness:{layout:"sport",symbol:"figure.run",label:"Activité",dark:"#30211e",light:"#fff0e8",accent:"#ffb18e",ink:"#a74726"},
 streak:{layout:"flame",symbol:"flame.fill",label:"Régularité",dark:"#35251c",light:"#fff1df",accent:"#ffc275",ink:"#9b551b"},
 focus:{layout:"timer",symbol:"timer",label:"Focus",dark:"#29243b",light:"#f0eafa",accent:"#cbbaff",ink:"#6650a3"},
 calendar:{layout:"calendar",symbol:"calendar",label:"Échéances",dark:"#292333",light:"#f7ebef",accent:"#f6a9c1",ink:"#a14265"},
 meals:{layout:"meal",symbol:"fork.knife",label:"À table",dark:"#30291e",light:"#fbf1de",accent:"#e9c78e",ink:"#865d22"},
 shopping:{layout:"shopping",symbol:"cart.fill",label:"Courses",dark:"#17302f",light:"#e4f5f2",accent:"#8ce2d2",ink:"#216d60"},
 progress:{layout:"chart",symbol:"chart.bar.fill",label:"Progression",dark:"#1b2c3c",light:"#e9f3ff",accent:"#98ceff",ink:"#34699b"},
 quick:{layout:"quick",symbol:"plus",label:"Capture rapide",dark:"#222b27",light:"#edf5ee",accent:"#b0ebc8",ink:"#326d4e"},
 sync:{layout:"cloud",symbol:"cloud",label:"Flow Cloud",dark:"#232b35",light:"#edf3fa",accent:"#a8cbe9",ink:"#416c96"},
 inventory:{layout:"stock",symbol:"shippingbox.fill",label:"Placard",dark:"#302a22",light:"#f7efdf",accent:"#e4c28e",ink:"#805c2b"},
 recipes:{layout:"favorites",symbol:"heart.fill",label:"Favoris",dark:"#38242a",light:"#fcecf0",accent:"#ffb3c5",ink:"#a33d60"},
 next:{layout:"next",symbol:"arrow.right.circle.fill",label:"Prochain pas",dark:"#1c3028",light:"#e7f6ec",accent:"#a6e5bb",ink:"#2e754b"}
};
export const palettes={sage:{dark:"#a1e8be",light:"#2b7650"},lavender:{dark:"#cbbaff",light:"#6650a3"},clay:{dark:"#ffc09e",light:"#9f492a"},blue:{dark:"#a6ceff",light:"#315e9d"},graphite:{dark:"#d3dae2",light:"#465364"}};
export function widgetVisual(id,mode="dark",theme="auto"){
 const v=widgetStyles[id]||widgetStyles.today,dark=mode!=="light",p=palettes[theme];
 return {...v,background:dark?v.dark:v.light,foreground:dark?"#f8fafc":"#172526",muted:dark?"#c2cbd0":"#4e6267",color:p?p[dark?"dark":"light"]:(dark?v.accent:v.ink),track:dark?"#ffffff20":"#182b3220"};
}
export function localWidgetTime(value){const d=new Date(value);if(!Number.isFinite(d.getTime()))return "";return String(d.getHours()).padStart(2,"0")+":"+String(d.getMinutes()).padStart(2,"0");}
export function widgetFamilyLimits(family){return family==="small"?{rows:2,hero:28,icon:28}:family==="medium"?{rows:3,hero:36,icon:42}:{rows:6,hero:48,icon:62};}
export function sportCompletion(item){const rows=item.rows||[];return rows.length?Math.round(rows.filter(r=>r.done===true).length*100/rows.length):0;}
