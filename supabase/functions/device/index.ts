// Deno / Supabase Edge runtime. No administrative key leaves this process.
import { createClient } from 'npm:@supabase/supabase-js@2.119.0';
import { deviceHandler } from '../../../api/device.ts';
const admin=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,{auth:{persistSession:false,autoRefreshToken:false}});
let weather:{at:number;data:unknown}|null=null;
Deno.serve(deviceHandler({
 async request(token,action,payload,op){const {data,error}=await admin.rpc('device_request',{p_token:token,p_action:action,p_payload:payload,p_op:op});if(error)throw error;return data;},
 async weather(){
  if(weather&&Date.now()-weather.at<15*60*1000)return weather.data;
  try{const r=await fetch('https://api.open-meteo.com/v1/forecast?latitude=46.5547&longitude=15.6459&current=temperature_2m,weather_code&timezone=Europe%2FLjubljana',{signal:AbortSignal.timeout(5000)});if(!r.ok)throw new Error();const d=await r.json();if(typeof d.current?.temperature_2m!=='number')throw new Error();const data={city:'Maribor',temperature:d.current.temperature_2m,code:d.current.weather_code,time:d.current.time,source:'Open-Meteo',stale:false};weather={at:Date.now(),data};return data;}
  catch{return weather?{...(weather.data as object),stale:true}:{city:'Maribor',unavailable:true,source:'Open-Meteo'};}
 }
}));
