import { describe,it,expect } from 'vitest';
import { catalog,summaries,replayWidgetEvents,widgetDay } from '../src/widgets/core.js';
const date='2026-12-11';
const base={revision:0,deleted:false,updatedAt:'2026-12-11T00:00:00Z'};
const habit={...base,id:'a',kind:'habit',data:{title:'Douche',days:[5],created:'2026-12-01',period:'Matin'}};
const check={...base,id:'check:a:2026-12-11',kind:'check',data:{habitId:'a',date,done:true}};
describe('Flow widgets',()=>{
 it('exposes 15 distinct summaries and uses actual habits',()=>{const result=summaries([habit,check],date);expect(new Set(catalog.map(x=>x.id)).size).toBe(15);expect(Object.keys(result)).toHaveLength(15);expect(result.today.primary).toBe('100 %');expect(result.routine.rows[0].done).toBe(true);});
 it('does not count a future habit or a check from yesterday',()=>{const result=summaries([habit,{...check,data:{...check.data,date:'2026-12-10'}},{...habit,id:'b',data:{...habit.data,created:'2026-12-12'}}],date);expect(result.today.primary).toBe('0 %');expect(result.routine.rows).toHaveLength(1);});
 it('does not expose health or journal notes',()=>{const result=summaries([{...base,id:'z',kind:'health',data:{note:'secret1'}},{...base,id:'w',kind:'wellbeing',data:{note:'secret2'}}],date);expect(JSON.stringify(result)).not.toContain('secret');});
 it('replays events with deterministic tie breaking and deletions',()=>{const events=[{event_id:'b',entity_id:'a',entity_type:'habit',logical_clock:1,operation:'put',payload:habit.data},{event_id:'a',entity_id:'a',entity_type:'habit',logical_clock:1,operation:'delete'},{event_id:'c',entity_id:'b',entity_type:'health',logical_clock:1,operation:'put',payload:{note:'private'}}];expect(replayWidgetEvents(events)).toEqual([{id:'a',kind:'habit',data:habit.data,deleted:false}]);expect(replayWidgetEvents([...events,{...events[0],event_id:'d',logical_clock:2,operation:'delete'}])).toEqual([]);});
 it('uses the same timezone as Flow at midnight',()=>expect(widgetDay(new Date('2026-12-10T23:30:00Z'))).toBe(date));
});

import { widgetStyles, widgetVisual, widgetFamilyLimits,localWidgetTime } from '../src/widgets/design.js';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
describe('Flow widgets V2',()=>{
 it('has a unique visual composition for each of the 15 widgets and supports all themes',()=>{
   expect(new Set(Object.values(widgetStyles).map(x=>x.layout)).size).toBe(15);
   for(const c of catalog)for(const mode of ['dark','light'])for(const theme of ['auto','sage','blue','lavender','clay','graphite']){
     const v=widgetVisual(c.id,mode,theme); expect(v.layout).toBe(widgetStyles[c.id].layout);expect(v.color).toMatch(/^#[a-f0-9]{6}$/i);expect(v.foreground).not.toBe(v.background);
   }
   expect(widgetFamilyLimits('small').hero).toBeLessThan(widgetFamilyLimits('large').hero);
   expect(localWidgetTime('invalid')).toBe('');
 });
 it('counts completed and planned sports without invented activity tracking',()=>{
  const sport={...habit,data:{...habit.data,title:'Posture'}};
  const basket={...base,id:'basket',kind:'task',data:{created:date,due:date,repeat:'none',category:'Basket',doneDates:[],title:'Basket',priority:'Normale'}};
  const s=summaries([sport,check,basket],date);
  expect(s.fitness.primary).toBe('1 / 2');expect(s.fitness.percent).toBe(50);
 });
 it('exercises all 15 native compositions in a Scriptable API mock, all sizes and both modes, empty and populated',()=>{
  const source=(['core.js','design.js','scriptable.js'].map(x=>readFileSync(new URL('../src/widgets/'+x,import.meta.url),'utf8').replace(/^export /gm,'')).join('\n')).replace('await main();Script.complete();','');
  class View {children:View[]=[];url='';addStack(){const s=new View();this.children.push(s);return s;}addText(){return {centerAlignText(){},rightAlignText(){}};}addImage(){return {};}addSpacer(){}centerAlignContent(){}layoutVertically(){}setPadding(){}}
  class Drawing {strokeEllipse(){}setStrokeColor(){}setLineWidth(){}addPath(){}strokePath(){}setFillColor(){}fillEllipse(){}setFont(){}setTextColor(){}setTextAlignedCenter(){}drawTextInRect(){}getImage(){return {};}fillRect(){}fillPath(){}}
  class Geometry {constructor(..._args:unknown[]){}}
  class P {addLines(){}addRoundedRect(){}}
  const sandbox={ListWidget:View,Color:Geometry,Point:Geometry,Rect:Geometry,Size:Geometry,Path:P,LinearGradient:Geometry,DrawContext:Drawing,Font:{systemFont(){},mediumSystemFont(){},boldSystemFont(){}},SFSymbol:{named(){return {applyFont(){},image:{}};}},Device:{isUsingDarkAppearance(){return true;}},Script:{name(){return 'Flow';}},config:{},testItems:summaries([habit,check],date),emptyItems:summaries([],date),output:[]};
  runInNewContext(source+`\nfor(const c of catalog)for(const family of ['small','medium','large','extraLarge'])for(const mode of ['dark','light','auto'])for(const items of [testItems,emptyItems,null]){const w=render(items?{items,date:'2026-12-11',at:'2026-12-11T15:00:00Z'}:null,c.id,mode,'auto',false,family);output.push(w.url);}`,sandbox,{timeout:10000});
  expect(sandbox.output).toHaveLength(540);
  expect(sandbox.output.some(x=>String(x).includes('capture=1'))).toBe(true);
 });
});
