import {sourceSampler} from './placement-context.mjs';

// Authored Dales pasture margins, inspired by the local stone field pattern.
// These are not a claim that the fictional roads contain mapped real walls.
// Physical source stations; independently measured against current terrain.
// Controls are [longitudinal delta, positive lateral distance]; different
// offsets and fieldward terminal turns give the long fields irregular edges.
const BOUNDARIES=[
 {segment:'herriot-swaledale',anchor:'swale-pasture-boundary',station:825,side:-1,controls:[[-45,13],[-23,13],[10,18],[40,23],[50,34]]},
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
// A separate, closed, irregular Wensleydale pasture. The old rejected station
// 1575 is not reused. Keep the flock behind its own wall, not at the roadside.
export function herriotWensleyEnclosureSites(samples,manifest){
 const segment='herriot-wensleydale',station=1925,side=1;
 const sheep=manifest?.assets?.find(a=>a.id==='yorkshire.1940.sheep'&&a.habitat.includes('pasture'));
 if(!sheep||!manifest.assets.some(a=>a.id==='yorkshire.1940.wallLow'))return {walls:[],sheep:[]};
 const at=sourceSampler(samples??[]),controls=[[-17,12],[12,14],[22,30],[8,43],[-17,37],[-24,23],[-17,12]];
 const source=samples?.filter(s=>s.segmentId===segment).map(s=>s.segmentProgressMeters).filter(Number.isFinite)??[];
 if(!source.length||station-24<Math.min(...source)||station+22>Math.max(...source))return {walls:[],sheep:[]};
 const point=(delta,offset)=>{const f=at(segment,station+delta);return f&&{x:f.x-f.tz*side*offset,z:f.z+f.tx*side*offset,yaw:Math.atan2(f.tx,f.tz),station:station+delta,side,rank:0};};
 const vertices=controls.map(([d,o])=>point(d,o));if(vertices.some(p=>!p))return {walls:[],sheep:[]};
 const path=[{x:vertices[0].x,z:vertices[0].z}];let length=0;
 for(let i=1;i<vertices.length;i++){const a=vertices[i-1],b=vertices[i],len=Math.hypot(b.x-a.x,b.z-a.z),n=Math.ceil(len/.82);length+=len;for(let j=1;j<=n;j++)path.push({x:a.x+(b.x-a.x)*j/n,z:a.z+(b.z-a.z)*j/n});}
 if(path.length>151||path.length<2||!Number.isFinite(length))return {walls:[],sheep:[]};
 const mid=path[Math.floor(path.length/2)],walls=[{type:'wall',segment,anchor:'wensley-enclosure-stone',station,length,path,x:mid.x,z:mid.z}];
 const herd=[[-8,20,.6],[3,26,-.9],[10,21,1.5]].map(([delta,offset,turn],i)=>{const p=point(delta,offset);return {type:'asset',asset:sheep,segment,anchor:'wensley-enclosure-ewe-'+(i+1),station:p.station,habitat:'pasture',alternatives:[{...p,yaw:p.yaw+turn}],x:p.x,z:p.z};});
 return {walls,sheep:herd};
}
