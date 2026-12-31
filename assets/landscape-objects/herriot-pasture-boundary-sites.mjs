import {sourceSampler} from './placement-context.mjs';

// Authored Dales pasture margins, inspired by the local stone field pattern.
// These are not a claim that the fictional roads contain mapped real walls.
// Physical source stations; independently measured against current terrain.
// Controls are [longitudinal delta, positive lateral distance]; different
// offsets and fieldward terminal turns give the long fields irregular edges.
const BOUNDARIES=[
 {segment:'herriot-swaledale',anchor:'swale-pasture-boundary',station:825,side:-1,controls:[[-45,13],[-23,13],[10,18],[40,23],[50,34]]},
 {segment:'herriot-wensleydale',anchor:'wensley-pasture-boundary',station:1575,side:-1,controls:[[-43,15],[-15,18],[16,23],[44,23],[48,42]]},
 {segment:'herriot-upper-dale',anchor:'upper-pasture-boundary',station:1325,side:-1,controls:[[-46,23],[-22,25],[8,20],[42,16],[47,34]]},
];
export function herriotPastureBoundarySites(samples,manifest){
 if(!samples?.length||!manifest?.assets?.some(a=>a.id==='yorkshire.1940.wallCurve'))return [];
 const sourceAt=sourceSampler(samples),bounds=new Map(),out=[];
 for(const p of samples){if(!p.segmentId||!Number.isFinite(p.segmentProgressMeters))continue;const b=bounds.get(p.segmentId)??[Infinity,-Infinity];b[0]=Math.min(b[0],p.segmentProgressMeters);b[1]=Math.max(b[1],p.segmentProgressMeters);bounds.set(p.segmentId,b);}
 for(const {segment,anchor,station,side,controls} of BOUNDARIES){
  const b=bounds.get(segment);if(!b||controls.some(([delta])=>station+delta<b[0]||station+delta>b[1]))continue;
  const points=[];for(const [delta,offset] of controls){const f=sourceAt(segment,station+delta);if(!f)break;points.push({x:f.x-f.tz*side*offset,z:f.z+f.tx*side*offset});}
  if(points.length!==controls.length)continue;
  const path=[points[0]];let length=0;
  for(let i=1;i<points.length;i++){const a=points[i-1],b=points[i],len=Math.hypot(b.x-a.x,b.z-a.z),n=Math.ceil(len/.82);length+=len;for(let j=1;j<=n;j++)path.push({x:a.x+(b.x-a.x)*j/n,z:a.z+(b.z-a.z)*j/n});}
  if(path.length>151||path.length<2||!Number.isFinite(length))continue;
  const mid=path[Math.floor(path.length/2)];out.push({type:'wall',segment,anchor,station,length,path,x:mid.x,z:mid.z});
 }
 return out;
}