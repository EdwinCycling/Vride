import {sourceSampler} from './placement-context.mjs';

// Authored, sparse upland vRide scenery; not mapped real-world livestock or walls.
// This planned layer is deliberately optional and evaluated only after existing owners.
const EDGE='herriot-fleet-moss-road';
const GROUPS=[
 ['fleet-upland-heather-west',1080,'heather',-1],
 ['fleet-upland-grass-west',1090,'grass',-1],
 ['fleet-upland-heather-east',1450,'heather',1],
 ['fleet-upland-grass-east',1462,'grass',1],
 ['fleet-upland-sheep-east',1480,'swaledale',1],
 ['fleet-upland-grass-high',1780,'grass',-1],
 ['fleet-upland-heather-high',1790,'heather',-1],
];
export function herriotFleetMossSites(samples,manifest){
  const line=(samples??[]).filter(p=>p.segmentId===EDGE);
  if(!line.length||!manifest)return [];
  const min=Math.min(...line.map(p=>p.segmentProgressMeters)),max=Math.max(...line.map(p=>p.segmentProgressMeters));
  const at=sourceSampler(line),assets=new Map(manifest.assets.map(a=>[a.id,a])),out=[];
  for(const [anchor,station,name,side] of GROUPS){
    const asset=assets.get('yorkshire.1940.'+name);
    if(!asset||!asset.habitat.includes('fell')||station-12<min||station+12>max)continue;
    const alternatives=[];
    for(const delta of [0,-5,5,-12,12]){
      const s=station+delta,f=at(EDGE,s);if(!f)continue;
      for(const extra of [0,4,9,16]){
        const offset=7+asset.clearance[1]/2+extra;
        const x=f.x-f.tz*side*offset,z=f.z+f.tx*side*offset,yaw=Math.atan2(f.x-x,f.z-z);
        alternatives.push({x,z,yaw,station:s,side,rank:Math.abs(delta)+extra*1.4});
      }
    }
    if(alternatives.length)out.push({type:'asset',asset,segment:EDGE,anchor,station,habitat:'fell',alternatives,x:alternatives[0].x,z:alternatives[0].z});
  }
  // One short dry-stone enclosure remnant, rather than a continuous wall on a fell.
  const station=1430,offset=11,length=14,f=station-length/2>=min&&station+length/2<=max&&at(EDGE,station);
  if(f)out.push({type:'wall',segment:EDGE,anchor:'fleet-upland-wall-remnant',station,offset,length,x:f.x-f.tz*offset,z:f.z+f.tx*offset});
  return out;
}
