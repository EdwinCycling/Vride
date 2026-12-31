import {sourceSampler} from './placement-context.mjs';

// Four irregular boundaries extend into fields, not another road-parallel strip.
// A gate-sized gap is retained from road and existing verge boundary.
const BOUNDARIES=[
 ['dales-road','dales-cross-field-wall',800,1,11,45,8],
 ['swaledale','swale-cross-field-wall',1245,-1,12,49,-5],
 ['wensleydale','wensley-cross-field-wall',760,-1,11,43,9],
 ['upper-dale','upper-cross-field-wall',1885,1,16,56,5],
];
export function herriotCrossFieldSites(samples,manifest){
 if(!samples?.length||!manifest?.assets?.some(a=>a.id==='yorkshire.1940.wallLow'))return [];
 const sourceAt=sourceSampler(samples),out=[];
 for(const [edge,anchor,station,side,start,length,skew] of BOUNDARIES){
  const segment='herriot-'+edge,source=samples.filter(p=>p.segmentId===segment);
  if(!source.length||station<Math.min(...source.map(p=>p.segmentProgressMeters))||station>Math.max(...source.map(p=>p.segmentProgressMeters)))continue;
  const f=sourceAt(segment,station);if(!f)continue;
  const steps=Math.ceil(Math.hypot(length,Math.abs(skew)+4)/.87),path=[];
  for(let i=0;i<=steps;i++){
   const t=i/steps,offset=side*(start+length*t),along=skew*t+1.5*Math.sin(Math.PI*t)+.5*Math.sin(2*Math.PI*t);
   path.push({x:f.x-f.tz*offset+f.tx*along,z:f.z+f.tx*offset+f.tz*along});}
  const mid=path[Math.floor(path.length/2)];out.push({type:'wall',segment,anchor,station,length,path,x:mid.x,z:mid.z});
 }
 return out;
}