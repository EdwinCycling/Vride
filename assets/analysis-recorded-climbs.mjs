import {recordedEffortSource} from './analysis-advanced-model.mjs?v=2';

/** Detect climbs on continuous recorded distance/elevation samples only.
 * A 10 m descent ends a climb. No interpolation across recording gaps. */
export function recordedClimbs(ride,{minGain=50,minDistance=500,minGrade=2,maxGap=12,descent=10}={}){
 recordedEffortSource(ride);
 const results=[];let valley=null,peak=null,previous=null;
 function emit(){
  if(!valley||!peak)return;
  const distance=peak.distanceMeters-valley.distanceMeters,gain=peak.elevation-valley.elevation,grade=100*gain/distance;
  if(distance>=minDistance&&gain>=minGain&&grade>=minGrade)results.push({start:valley.elapsed,end:peak.elapsed,distance,gain,grade});
 }
 for(const p of ride.samples){
  if(!Number.isFinite(p?.elapsed)||!Number.isFinite(p.distanceMeters)||!Number.isFinite(p.elevation)||p.distanceMeters<0){emit();valley=peak=previous=null;continue;}
  const dt=previous?p.elapsed-previous.elapsed:0,dx=previous?p.distanceMeters-previous.distanceMeters:0;
  if(previous&&(dt<=0||dt>maxGap||dx<0||dx>dt*55||(p.segment??null)!==(previous.segment??null))){emit();valley=peak=null;}
  if(!valley){valley=peak=p;}
  else if(p.elevation<valley.elevation){valley=peak=p;}
  else if(p.elevation>=peak.elevation){peak=p;}
  else if(peak.elevation-p.elevation>=descent){emit();valley=peak=p;}
  previous=p;
 }
 emit();return results.sort((a,b)=>b.gain-a.gain);
}
