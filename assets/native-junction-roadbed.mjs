import {fitStandaloneRoadbed} from './standalone-roadbed.js?v=1';

// Refit the native mesh beneath the rendered junctions. The original survey
// remains the basis of the terrain, and disconnected runs must stay separate.
export function fitNativeJunctionRoadbeds(heights,grid,size,samples,ids,frame){
 const allowed=new Set(ids),half=size/2;
 let run=[],id=null,changed=0,deepest=0;
 const flush=()=>{
  if(run.length>1){
   const result=fitStandaloneRoadbed(heights,grid,size,run,run.map(p=>({x:-p.tz,z:p.tx})),{loop:false});
   changed+=result.changed;deepest=Math.max(deepest,result.deepest);
  }
  run=[];
 };
 for(const sample of samples){
  if(!allowed.has(sample.segmentId)){if(run.length)flush();id=null;continue;}
  const p=frame.toLocal(sample);
  if(id!==sample.segmentId||Math.max(Math.abs(p.x),Math.abs(p.z))>half+8){flush();id=sample.segmentId;}
  if(Math.max(Math.abs(p.x),Math.abs(p.z))<=half+8)run.push(p);
 }
 flush();
 return {changed,deepest};
}
