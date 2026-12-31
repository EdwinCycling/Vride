import {sourceSampler} from './placement-context.mjs';

// Authored field boundaries inspired by the Dales. Physical source stations,
// never route-direction offsets or claims of mapped real-world livestock.
// Short broken stretches leave open views, field gates and farm approaches.
const WALLS=[
 ['dales-road','dales-verge-stone',745,52,5.8],
 ['upper-dale','upper-verge-stone',1150,48,-6.5],
 ['upper-dale','upper-field-stone',1840,62,13],
 ['market-road','market-verge-stone',805,36,-5.8],
 ['swaledale','swale-verge-stone',1300,47,-6.5],
 ['wensleydale','wensley-verge-stone',705,55,-5.8],
];
const SHEEP=[
 ['dales-road','dales-pasture-ewe-a',725,1,16],
 ['dales-road','dales-pasture-ewe-b',745,1,20],
 ['upper-dale','upper-pasture-ewe-a',1780,1,16],
 ['upper-dale','upper-pasture-ewe-b',1793,1,12],
 ['swaledale','swale-pasture-ewe-a',1287,-1,16],
 ['swaledale','swale-pasture-ewe-b',1315,-1,19],
 ['market-road','market-pasture-ewe-a',780,-1,20],
 ['market-road','market-pasture-ewe-b',795,-1,28],
];
export function herriotFieldSites(samples,manifest){
 if(!samples?.length||!manifest)return [];
 const at=sourceSampler(samples),bounds=new Map(),out=[];
 for(const p of samples){if(!p.segmentId||!Number.isFinite(p.segmentProgressMeters))continue;
  const b=bounds.get(p.segmentId)??[Infinity,-Infinity];b[0]=Math.min(b[0],p.segmentProgressMeters);b[1]=Math.max(b[1],p.segmentProgressMeters);bounds.set(p.segmentId,b);}
 const has=(seg,s,margin)=>{const b=bounds.get(seg);return !!b&&s-margin>=b[0]&&s+margin<=b[1];};
 for(const [edge,anchor,station,length,offset] of WALLS){const segment='herriot-'+edge;
  const f=has(segment,station,length/2)&&at(segment,station);if(!f)continue;
  out.push({type:'wall',segment,anchor,station,length,offset,x:f.x-f.tz*offset,z:f.z+f.tx*offset});}
 const asset=manifest.assets.find(a=>a.id==='yorkshire.1940.sheep'&&a.habitat.includes('pasture'));
 if(!asset)return out;
 for(const [edge,anchor,station,side,offset] of SHEEP){const segment='herriot-'+edge;
  if(!has(segment,station,9))continue;const alternatives=[];
  for(const delta of [0,-5,5,-9,9]){const s=station+delta,f=at(segment,s);if(!f)continue;
   for(const extra of [0,5,10]){const d=offset+extra,x=f.x-f.tz*side*d,z=f.z+f.tx*side*d;
    alternatives.push({x,z,yaw:Math.atan2(f.tx,f.tz)+side*.4,station:s,side,rank:Math.abs(delta)+extra*1.6});}}
  if(alternatives.length)out.push({type:'asset',asset,segment,anchor,station,habitat:'pasture',alternatives,x:alternatives[0].x,z:alternatives[0].z});}
 return out;
}