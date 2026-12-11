import { readFile,writeFile,mkdir } from 'node:fs/promises';
import sharp from 'sharp';
import {catalog} from '../src/widgets/core.js';
import {widgetStyles} from '../src/widgets/design.js';
const esc=s=>String(s).replace(/[&<>"]/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[x]));
export async function buildWidgets(){
 await mkdir('dist/widgets',{recursive:true});
 const core=await readFile('src/widgets/core.js','utf8');
 const design=await readFile('src/widgets/design.js','utf8');
 const companion=await readFile('src/widgets/scriptable.js','utf8');
 // A standalone Scriptable script, with no downloaded/evaluated remote source.
 await writeFile('dist/widgets/Flow.js',core.replace(/^export /gm,'')+'\n'+design.replace(/^export /gm,'')+'\n'+companion);
 const manifest=JSON.parse(await readFile('dist/manifest.webmanifest','utf8'));
 manifest.widgets=[];
 for(const c of catalog){
  const tag='flow-'+c.id;
  const style=widgetStyles[c.id];
  const tb=(text,props={})=>({type:'TextBlock',text,wrap:true,...props});
  const header=tb('flow.  ·  '+style.label,{weight:'Bolder',size:'Small',color:'Accent'});
  const value=tb('${primary}',{weight:'Bolder',size:'ExtraLarge',horizontalAlignment:'Center',maxLines:2});
  const sub=tb('${secondary}',{spacing:'Small',size:'Small',isSubtle:true,horizontalAlignment:'Center',maxLines:2});
  const line=(n,prefix='')=>tb(prefix+'${line'+n+'}',{spacing:'Small',maxLines:1});
  const stamp=tb('${stamp}',{size:'Small',isSubtle:true,horizontalAlignment:'Center',wrap:true,maxLines:2});
  const rows=(prefix='')=>[line(1,prefix),line(2,prefix)];
  const fact=(title,text)=>({type:'FactSet',facts:[{title,value:text}]});
  const glyph={ring:'◉',sport:'↗',flame:'🔥',timer:'◷',quick:'＋',cloud:'☁',next:'→',favorites:'♥',meal:'🍽',stock:'▣',chart:'▥'}[style.layout]||'';
  const bigIcon=tb(glyph,{size:'ExtraLarge',horizontalAlignment:'Center',color:'Accent',weight:'Bolder'});
  let body;
  switch(style.layout){
   case 'ring':body=[header,bigIcon,value,sub,...rows(),stamp];break;
   case 'checklist':body=[header,value,sub,...rows(),stamp];break;
   case 'priority':body=[header,tb('${primary} à faire',{weight:'Bolder',size:'Large'}),sub,...rows('• '),stamp];break;
   case 'sport':body=[header,bigIcon,value,sub,...rows(),stamp];break;
   case 'flame':body=[header,bigIcon,value,sub,stamp];break;
   case 'timer':body=[header,bigIcon,value,sub,stamp];break;
   case 'calendar':body=[header,value,sub,fact('Échéance','${line1}'),fact('Suivante','${line2}'),stamp];break;
   case 'meal':body=[header,bigIcon,tb('${line1}',{size:'Large',weight:'Bolder',horizontalAlignment:'Center',maxLines:2}),sub,stamp];break;
   case 'shopping':body=[header,value,sub,...rows('□ '),stamp];break;
   case 'chart':body=[header,bigIcon,value,sub,tb('${trend}',{size:'Medium',horizontalAlignment:'Center',color:'Accent'}),stamp];break;
   case 'quick':body=[header,bigIcon,tb('Nouvelle tâche',{weight:'Bolder',horizontalAlignment:'Center',size:'Large'}),sub,stamp];break;
   case 'cloud':body=[header,bigIcon,value,sub,stamp];break;
   case 'stock':body=[header,value,sub,...rows(),stamp];break;
   case 'favorites':body=[header,bigIcon,value,sub,...rows(),stamp];break;
   case 'next':body=[header,bigIcon,value,sub,stamp];break;
   default:body=[header,value,sub,...rows(),stamp];
  }
  const template={type:'AdaptiveCard',$schema:'http://adaptivecards.io/schemas/adaptive-card.json',version:'1.5',body,actions:[{type:'Action.Execute',title:c.id==='focus'?'Ouvrir le minuteur':c.id==='quick'?'Ouvrir les tâches':'Ouvrir Flow',verb:'open:'+c.id}]};
  const empty={primary:'Flow',secondary:'Activez les résumés dans Widget Studio.',line1:'',line2:'',trend:'',stamp:'Aucune donnée personnelle affichée'};
  await writeFile('dist/widgets/'+c.id+'.json',JSON.stringify(template));
  await writeFile('dist/widgets/'+c.id+'-empty.json',JSON.stringify(empty));
  const svg='<svg xmlns="http://www.w3.org/2000/svg" width="600" height="400"><rect width="600" height="400" fill="'+style.dark+'"/><rect x="22" y="22" width="556" height="356" rx="26" fill="'+style.dark+'"/><text x="54" y="80" fill="'+style.accent+'" font-size="32" font-weight="bold" font-family="sans-serif">flow.</text><text x="54" y="136" fill="#eef5ef" font-size="29" font-family="sans-serif">'+esc(c.title)+'</text><text x="54" y="198" fill="'+style.accent+'" font-size="40" font-weight="bold" font-family="sans-serif">'+esc(glyph||'Aperçu')+'</text><text x="54" y="244" fill="#d1dfd5" font-size="19" font-family="sans-serif">Vos informations en un coup d’œil</text><rect x="54" y="284" width="492" height="54" rx="12" fill="#496c58"/><text x="300" y="318" text-anchor="middle" fill="#ffffff" font-size="20" font-family="sans-serif">Ouvrir Flow</text></svg>';
  await sharp(Buffer.from(svg)).png().toFile('dist/widgets/'+c.id+'-preview.png');
  manifest.widgets.push({name:'Flow · '+c.title,short_name:c.title,description:c.description,tag,template:tag,ms_ac_template:'widgets/'+c.id+'.json',data:'widgets/'+c.id+'-empty.json',type:'application/json',screenshots:[{src:'widgets/'+c.id+'-preview.png',sizes:'600x400',label:'Aperçu '+c.title,platform:'Windows'}],auth:false,multiple:true});
 }
 await writeFile('dist/manifest.webmanifest',JSON.stringify(manifest,null,2));
}
