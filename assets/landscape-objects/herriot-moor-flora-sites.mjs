import {sourceSampler} from './placement-context.mjs';

// A handful of broken upland patches, never a repeated avenue. Source stations
// are physical vRide metres, not claimed real-world survey coordinates.
// The planner checks terrain, water, every road, old owners and visibility.
const GROUPS=[
 ['moor-return','moor-west',420,-1,'moor'],
 ['moor-return','moor-middle',1880,1,'moor'],
 ['moor-return','moor-east',3250,-1,'moor'],
 ['buttertubs-north','north-lower',980,1,'fell'],
 ['buttertubs-north','north-mid',1740,-1,'fell'],
 ['buttertubs-north','north-upper',2570,1,'fell'],
];
export function herriotMoorFloraSites(samples,manifest){
 if(!manifest||!samples?.length)return [];
 const byAsset=new Map(manifest.assets.map(a=>[a.id,a])),out=[];
 for(const [edge,key,station,side,habitat] of GROUPS){
  const segment='herriot-'+edge,line=samples.filter(p=>p.segmentId===segment);
  if(!line.length)continue;
  const min=Math.min(...line.map(p=>p.segmentProgressMeters)),max=Math.max(...line.map(p=>p.segmentProgressMeters)),at=sourceSampler(line);
  for(const [name,shift] of [['heather',0],['grass',13],['boulder',25]]){
   const s0=station+shift,asset=byAsset.get('yorkshire.1940.'+name);
   if(!asset||!asset.habitat.includes(habitat)||s0-12<min||s0+12>max)continue;
   const alternatives=[];
   for(const delta of [0,-5,5,-12,12]){
    const s=s0+delta,f=at(segment,s);if(!f)continue;
    for(const extra of [0,4,9,16]){
     const offset=8+asset.clearance[1]/2+extra;
     const x=f.x-f.tz*side*offset,z=f.z+f.tx*side*offset;
     alternatives.push({x,z,yaw:Math.atan2(f.x-x,f.z-z),station:s,side,rank:Math.abs(delta)+extra*1.4});
    }
   }
   if(alternatives.length)out.push({type:'asset',asset,segment,anchor:key+'-'+name,station:s0,habitat,alternatives,x:alternatives[0].x,z:alternatives[0].z});
  }
 }
 return out;
}
