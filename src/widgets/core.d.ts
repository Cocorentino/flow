export interface WidgetMeta {id:string;title:string;page:string;icon:string;accent:string;description:string}
export interface WidgetRow {text:string;detail:string;done?:boolean}
export interface WidgetTrend {label:string;percent:number;total:number;done:number}
export interface WidgetSummary extends WidgetMeta {primary:string;secondary:string;rows:WidgetRow[];percent?:number;trend?:WidgetTrend[]}
export const catalog:WidgetMeta[];
export const upcoming:{id:string;title:string;description:string}[];
export function widgetDay(now?:Date):string;
export function shift(day:string,n:number):string;
export function summaries(records:unknown[],date:string,context?:{status?:string;detail?:string;at?:string}):Record<string,WidgetSummary>;
export function replayWidgetEvents(events:unknown[]):unknown[];
