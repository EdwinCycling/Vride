import {createWorldRoadLayout,createWorldRideSurface} from '../assets/ride-surface.js';
import {createWorldRouteRuntime,createElevationProfileSampler} from '../assets/world-route-runtime.js';
import {WORLD_MAP_GRAPH} from '../assets/world-map-graph.js';
import {buildWorldRouteGeometry} from '../assets/world-route-geometry.js';
import {planPineJunctionRevision} from './pine-junction-revision-plan.mjs';
import {compileWorldCircuit} from '../assets/world-circuits.js';
const original=buildWorldRouteGeometry(WORLD_MAP_GRAPH), plan=planPineJunctionRevision(original,{includeRuntimeDraft:true}),{graph,physicalGraph}=plan.runtimeDraft;
const heights=new WeakMap(),h=(p,m)=>{if(!heights.has(p))heights.set(p,createElevationProfileSampler(p)); return heights.get(p)(m)};
function closestRatio(layout,x,z,center){let d=Infinity,r=center;for(let i=-1000;i<=1000;i++){const t=center+i*.10/layout.mapLength;if(t<0||t>1)continue;const p=layout.xyAt(t),n=Math.hypot(x-p[0],z-p[1]);if(n<d){d=n;r=t;}}return r;}
for(const c of plan.connectors){const ids=[c.a,c.b,c.id], layouts=new Map(physicalGraph.segments.filter(e=>ids.includes(e.id)).map(e=>[e.id,createWorldRoadLayout(e,h)])),surf=createWorldRideSurface(layouts),arc=layouts.get(c.id);for(const [id,end] of [[c.a,0],[c.b,1]]){const old=layouts.get(id),anchor=end?60/old.segment.lengthMeters:1-60/old.segment.lengthMeters;let n=0,maxDelta=0,at=0;for(let m=0;m<30;m+=.5){const r=end?1-m/c.arcLengthM:m/c.arcLengthM;for(const lane of [-.4,0,.4]){const p=surf.sample({id:c.id,ratio:r,direction:1},lane,{});if(!p)continue;const q=closestRatio(old,p.x,p.z,anchor),y=surf.heightAt({id,ratio:q,ownerRatio:q},p.x,p.z,p.y);if(Number.isFinite(y)){n++;const delta=Math.abs(y-p.y);if(delta>maxDelta){maxDelta=delta;at=m;}}}}console.log(c.id,id,{overlapSamples:n,maxDelta,at});}}
for(const c of plan.circuits.filter(x=>x.replacements.length)){const co=compileWorldCircuit(graph,{id:c.id,start:c.newStart,edges:c.edges}), r=createWorldRouteRuntime({graph,startNodeId:c.newStart,itinerary:co.legs});let hits=new Set();for(let m=0;m<co.distanceMeters;m+=5){const s=r.sampleSurfaceAt(m);if(!physicalGraph.segments.some(e=>e.id===s.id))throw Error('Missing physical owner '+s.id);if(s.id.endsWith('-turn'))hits.add(s.id)}console.log(c.id,'owners ok',hits.size)}

