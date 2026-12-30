import {WORLD_MAP_GRAPH} from '../assets/world-map-graph.js';
import {buildWorldRouteGeometry} from '../assets/world-route-geometry.js';
import {WORLD_CIRCUITS,compileWorldCircuit} from '../assets/world-circuits.js';
import {WORLD_TIME_TRIALS,compileWorldTimeTrial,withWorldMountainSlice} from '../assets/world-time-trials.js';
import {createWorldRouteRuntime} from '../assets/world-route-runtime.js';
import {makeRoadIndex} from '../assets/world-roadbed.js';

export const graph=buildWorldRouteGeometry(WORLD_MAP_GRAPH);
export function routeFixture(id,laps=1){
  const circuit=WORLD_CIRCUITS.find(c=>c.id===id),trial=WORLD_TIME_TRIALS.find(c=>c.id===id);
  if(!circuit&&!trial)throw Error('Unknown route '+id);
  const g=trial?withWorldMountainSlice(graph,trial):graph;
  const route=trial?compileWorldTimeTrial(g,trial):compileWorldCircuit(g,circuit);
  const runtime=createWorldRouteRuntime({graph:g,startNodeId:route.start,itinerary:route.legs,finite:!!trial});
  const length=route.distanceMeters;
  function sample(s){
    const q=s===length?length:Math.max(0,Math.min(length,s));
    return runtime.sampleAt(q);
  }
  function frameAt(s){
    if(!Number.isFinite(s)||s<0||s>length*laps+.001)return null;
    const q=s>length?s%length:s,p=sample(q),a=sample(Math.max(0,q-1)),b=sample(Math.min(length,q+1));
    const dx=b.x-a.x,dz=b.z-a.z,n=Math.hypot(dx,dz)||1;
    return {x:p.x,y:p.y,z:p.z,yaw:Math.atan2(-dx/n,-dz/n),halfWidth:3.5};
  }
  const points=[];
  for(let s=0;s<length;s+=4){const p=sample(s);points.push({...p,segmentId:id,segmentProgressMeters:s});}
  points.push({...sample(length),segmentId:id,segmentProgressMeters:length});
  const index=makeRoadIndex(points);
  // Cross-road terrain is a test surface projected from the real route profile.
  const ground=(x,z)=>index.nearest(x,z,60)?.y??null;
  const roadDistance=(x,z)=>{const n=index.nearest(x,z,60);return n?Math.max(0,n.d-3.5):Infinity;};
  return {id,route,graph:g,length,laps,frameAt,ground,roadDistance,points,nearest:(x,z,r=60)=>index.nearest(x,z,r)};
}
