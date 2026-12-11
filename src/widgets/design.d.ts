export interface WidgetStyle{layout:string;symbol:string;label:string;dark:string;light:string;accent:string;ink:string}
export const widgetStyles:Record<string,WidgetStyle>;
export const palettes:Record<string,{dark:string;light:string}>;
export function widgetVisual(id:string,mode?:string,theme?:string):WidgetStyle & {background:string;foreground:string;muted:string;color:string;track:string};
export function localWidgetTime(value:string):string;
export function widgetFamilyLimits(family:string):{rows:number;hero:number;icon:number};
export function sportCompletion(item:{rows?:{done?:boolean}[]}):number;
