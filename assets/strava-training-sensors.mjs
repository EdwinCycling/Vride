// Compact, time-weighted Strava sensor summaries. Raw streams never leave this function.
// Interval durations are estimates because Strava may downsample the original stream.
export const TRAINING_SENSOR_VERSION=1;
const finite=v=>typeof v==='number'&&Number.isFinite(v);
const valid=(v,lo,hi)=>finite(v)&&v>=lo&&v<=hi;
export function summarizeTrainingSensors(samples,movingSeconds,{indoor=false}={}){
 if(!Array.isArray(samples)||!finite(movingSeconds)||movingSeconds<=0)return null;
 const heart=new Map(),power=new Map();let elapsed=0;
 const add=(map,value,seconds)=>map.set(value,(map.get(value)??0)+seconds);
 for(let i=1;i<samples.length&&elapsed<movingSeconds;i++){
  const a=samples[i-1],b=samples[i],dt=b.elapsed-a.elapsed;
  if(a.segment!==b.segment||!finite(dt)||dt<=0||dt>15)continue;
  // A known stationary interval is excluded. Without distance or speed, use the
  // time stream as an estimate, bounded by the reported moving duration.
  if(!indoor&&finite(a.distanceMeters)&&finite(b.distanceMeters)){
   if(b.distanceMeters<=a.distanceMeters)continue;
  }else if(finite(a.speed)&&finite(b.speed)&&a.speed<=0&&b.speed<=0)continue;
  const seconds=Math.min(dt,movingSeconds-elapsed);elapsed+=seconds;
  if(valid(a.heartRate,25,250)&&valid(b.heartRate,25,250))
   add(heart,Math.round((a.heartRate+b.heartRate)/2),seconds);
  if(valid(a.power,0,5000)&&valid(b.power,0,5000)){
   // 5 W buckets keep the stored result bounded. The last bucket covers 2400 W and above.
   add(power,Math.min(2400,Math.round((a.power+b.power)/10)*5),seconds);
  }
 }
 const bins=map=>[...map].sort(([a],[b])=>a-b).map(([value,seconds])=>({value,seconds}));
 return {version:TRAINING_SENSOR_VERSION,heartRate:bins(heart),power:bins(power)};
}
// A valid empty summary also means the stream was checked and had no usable sensor.
export function readTrainingSensors(value,duration){
 if(value?.version!==TRAINING_SENSOR_VERSION||!finite(duration)||duration<=0)return null;
 function read(list,lo,hi,max){
  if(!Array.isArray(list)||list.length>max)return null;
  let total=0;const out=[];
  for(const item of list){
   if(!valid(item?.value,lo,hi)||!finite(item.seconds)||item.seconds<=0)return null;
   total+=item.seconds;if(total>duration+1e-6)return null;
   out.push({value:item.value,seconds:item.seconds});
  }
  return out;
 }
 const heartRate=read(value.heartRate,25,250,226),power=read(value.power,0,2400,481);
 return heartRate&&power?{heartRate,power}:null;
}
