import { readFile,writeFile,mkdir } from 'node:fs/promises';
import sharp from 'sharp';
import {catalog} from '../src/widgets/core.js';
const esc=s=>String(s).replace(/[&<>"]/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[x]));
export async function buildWidgets(){
 await mkdir('dist/widgets',{recursive:true});
 const core=await readFile('src/widgets/core.js','utf8');
 const companion=await readFile('src/widgets/scriptable.js','utf8');
 // A standalone Scriptable script, with no downloaded/evaluated remote source.
 await writeFile('dist/widgets/Flow.js',core.replace(/^export /gm,'')+'\n'+companion);
 const manifest=JSON.parse(await readFile('dist/manifest.webmanifest','utf8'));
 manifest.widgets=[];
 for(const c of catalog){
  const tag='flow-'+c.id;
  const template={type:'AdaptiveCard',$schema:'http://adaptivecards.io/schemas/adaptive-card.json',version:'1.5',body:[
   {type:'TextBlock',text:'flow.  ·  '+c.title,weight:'Bolder',size:'Small',color:'Accent',wrap:true},
   {type:'TextBlock',text:'${primary}',weight:'Bolder',size:'ExtraLarge',wrap:true,maxLines:2},
   {type:'TextBlock',text:'${secondary}',spacing:'None',size:'Small',isSubtle:true,wrap:true,maxLines:2},
   {type:'TextBlock',text:'${line1}',wrap:true,maxLines:1},
   {type:'TextBlock',text:'${line2}',spacing:'Small',wrap:true,maxLines:1},
   {type:'TextBlock',text:'${stamp}',size:'Small',isSubtle:true,wrap:true,maxLines:2}
  ],actions:[{type:'Action.Execute',title:'Ouvrir Flow',verb:'open:'+c.id}]};
  const empty={primary:'Flow',secondary:'Activez les résumés dans Widget Studio.',line1:'',line2:'',stamp:'Aucune donnée personnelle affichée'};
  await writeFile('dist/widgets/'+c.id+'.json',JSON.stringify(template));
  await writeFile('dist/widgets/'+c.id+'-empty.json',JSON.stringify(empty));
  const svg='<svg xmlns="http://www.w3.org/2000/svg" width="600" height="400"><rect width="600" height="400" fill="#192a22"/><rect x="22" y="22" width="556" height="356" rx="26" fill="#243b30"/><text x="54" y="80" fill="#a9e8cb" font-size="32" font-weight="bold" font-family="sans-serif">flow.</text><text x="54" y="136" fill="#eef5ef" font-size="29" font-family="sans-serif">'+esc(c.title)+'</text><text x="54" y="198" fill="#a9e8cb" font-size="40" font-weight="bold" font-family="sans-serif">Aperçu</text><text x="54" y="244" fill="#d1dfd5" font-size="19" font-family="sans-serif">Vos informations en un coup d’œil</text><rect x="54" y="284" width="492" height="54" rx="12" fill="#496c58"/><text x="300" y="318" text-anchor="middle" fill="#ffffff" font-size="20" font-family="sans-serif">Ouvrir Flow</text></svg>';
  await sharp(Buffer.from(svg)).png().toFile('dist/widgets/'+c.id+'-preview.png');
  manifest.widgets.push({name:'Flow · '+c.title,short_name:c.title,description:c.description,tag,template:tag,ms_ac_template:'widgets/'+c.id+'.json',data:'widgets/'+c.id+'-empty.json',type:'application/json',screenshots:[{src:'widgets/'+c.id+'-preview.png',sizes:'600x400',label:'Aperçu '+c.title,platform:'Windows'}],auth:false,multiple:true});
 }
 await writeFile('dist/manifest.webmanifest',JSON.stringify(manifest,null,2));
}
