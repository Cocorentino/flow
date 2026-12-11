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
