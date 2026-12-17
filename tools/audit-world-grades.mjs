// Print all 27 circuit and 14 fixed time-trial results as CSV; no FTMS device is used.
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { sampleRideGrade } from '../assets/ride-load-transition.js';
import { WORLD_MAP_GRAPH } from '../assets/world-map-graph.js';
import { WORLD_CIRCUITS, compileWorldCircuit } from '../assets/world-circuits.js';
import { compileAllWorldTimeTrials } from '../assets/world-time-trials.js';
import { buildWorldRouteGeometry } from '../assets/world-route-geometry.js';
import { createWorldRouteRuntime } from '../assets/world-route-runtime.js';
const source=readFileSync(new URL('../ride.html',import.meta.url),'utf8');
const graph=buildWorldRouteGeometry(WORLD_MAP_GRAPH);
runInNewContext(source.match(/function harmonizeWorldRouteElevations\(graph\) \{[\s\S]*?\n\}/)[0]+'; harmonizeWorldRouteElevations(graph);',{graph});
const flanders=WORLD_CIRCUITS.find(c=>c.id==='tuesday-group-ride-flanders');
const routes=[flanders,...WORLD_CIRCUITS.filter(c=>c!==flanders)].map(c=>compileWorldCircuit(graph,c,{includeProfileLegs:true})).concat(compileAllWorldTimeTrials(graph));
console.log("route,id,km,min grade %,max grade %,max grade step old (pp),max grade step new (pp),retained sample distance km");
for(const r of routes) {
  const end=r.distanceMeters, finished=r.type==='time-trial';
  const runtime=createWorldRouteRuntime({graph,startNodeId:r.start,itinerary:r.legs,finite:finished});
  const elevation=d=>{
    const distance=finished?Math.min(d,end):d>end?d%end:d;
    let low=0,high=r.profileLegs.length-1;
    while(low<high){const mid=(low+high)>>1;if(distance>r.profileLegs[mid+1].startMeters)low=mid+1;else high=mid;}
    const leg=r.profileLegs[low], local=Math.max(0,Math.min(leg.lengthMeters,distance-leg.startMeters));
    return leg.sampleElevation(leg.reverse?leg.lengthMeters-local:local);
  };
  for(const d of [0,end*.03,end*.1,end*.26,end*.5,end*.9,end*.99,end]){
    if(Math.abs(elevation(d)-runtime.sampleAt(d).elevationMeters)>0.001) throw Error(r.id+' graph/profile mismatch at '+d);
  }
  let min=Infinity,max=-Infinity,previousRaw=0,previousNew=0,oldStep=0,newStep=0;
  // 2.78 m per sample = 40 km/h at 4 Hz.
  for(let d=0; d<end; d+=2.78) {
    const raw=(elevation(d+2)-elevation(Math.max(0,d-2)))/4*100;
    const next=sampleRideGrade(elevation,d,{endMeters:finished?end:Infinity});
    if(!Number.isFinite(raw)||!Number.isFinite(next))throw Error(r.id);
    min=Math.min(min,next);max=Math.max(max,next);
    if(d>0){oldStep=Math.max(oldStep,Math.abs(raw-previousRaw));newStep=Math.max(newStep,Math.abs(next-previousNew));}
    previousRaw=raw;previousNew=next;
  }
  const route=runtime.advance(end).state;
  if(Math.abs(route.progressMeters-end)>0.001) throw Error(r.id);
  console.log([finished?'time trial':'circuit',r.id,end/1000,min,max,oldStep,newStep,route.progressMeters/1000].map(x=>typeof x==='number'?x.toFixed(2):x).join(','));
}
