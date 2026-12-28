// Production world surface preparation mirrors audit-world-crossings.mjs; no browser, network or trainer.
import { readFileSync } from 'node:fs';
import {runInNewContext} from 'node:vm';
import { WORLD_MAP_GRAPH } from '../assets/world-map-graph.js';
import { buildWorldRouteGeometry } from '../assets/world-route-geometry.js';
import { createElevationProfileSampler } from '../assets/world-route-runtime.js';
import { createSharedRoadCorridor,sharedRoadOptionsFor,makeRoadSeamClipper } from '../assets/road-corridor.js';
import {connectBorderlandsRoadSurface,connectPienzaRoadSurface,createWorldRoadLayout,createWorldRideSurface,roadApronHeight,triangleHeightAt,createCoastSandApproach} from '../assets/ride-surface.js';
import { connectWorldCrossingHeights } from '../assets/world-crossing-heights.js';
import {connectStreetFanLevels,mergeStreetFanPavement} from '../assets/world-junctions.js';
import {applyWorldConnectorDetours} from '../assets/world-connector-detours.js';
import { routePolylineLength } from '../assets/world-route-geometry.js';
const page=readFileSync(new URL('../ride.html',import.meta.url),'utf8');
const graph=buildWorldRouteGeometry(WORLD_MAP_GRAPH), elevation=new WeakMap();
const heightAt=(profile,station)=>{if(!elevation.has(profile))elevation.set(profile,createElevationProfileSampler(profile));return elevation.get(profile)(station);};
runInNewContext(page.match(/function harmonizeWorldRouteElevations\(graph\) \{[\s\S]*?\n\}/)[0]+';harmonizeWorldRouteElevations(graph);',{graph});
for(const segment of graph.segments.filter(s=>s.kind==='gpx-route'&&!s.nativeRouteSection)){
  const corridor=createSharedRoadCorridor(segment.mapPoints,r=>heightAt(segment.elevationProfile,r*segment.lengthMeters),sharedRoadOptionsFor(segment));
  if(corridor.ranges.length)segment.sharedRoad=corridor;
}
applyWorldConnectorDetours(graph);
connectPienzaRoadSurface(graph.segments,heightAt);
connectBorderlandsRoadSurface(graph.segments,heightAt);
connectWorldCrossingHeights(graph.segments,heightAt);
const streetFanHubs=connectStreetFanLevels(graph,heightAt);
const graphById=new Map(graph.segments.map(leg=>[leg.id,leg]));
const junctions=new Set(graph.junctions.map(j=>j.id));
const gpxNodes=new Set(graph.segments.filter(s=>s.kind==='gpx-route').flatMap(s=>[s.from,s.to]));
const apronNodes=new Map([...junctions,...gpxNodes,...streetFanHubs.keys(),'hill-summit'].map(id=>{
  const node=graph.nodes.find(n=>n.id===id);
  const edge=graph.segments.find(e=>e.from===id||e.to===id);
  const y=Number.isFinite(Number(node.elevationMeters)) ? Number(node.elevationMeters) : heightAt(edge.elevationProfile,edge.from===id?0:edge.lengthMeters);
  return [id,{node,y,radius:id==='track-gate'?6.5:junctions.has(id)||id==='hill-summit'?5.5:4.1}];
}));
const layouts=new Map(),clippers=new Map();
const frame=new Function(`return (${page.match(/function worldPolylineFrameAt\(points, ratio\) \{[\s\S]*?\n\}/)[0]})`)();
for(const leg of graph.segments){
  if(leg.logicalOnly)continue;
  const len=routePolylineLength(leg.mapPoints), clear=id=>junctions.has(id)||streetFanHubs.has(id)?24:gpxNodes.has(id)?16:0;
  const from=Math.min(.49,clear(leg.from)/len),to=1-Math.min(.49,clear(leg.to)/len);
  const marks=['trail','track'].includes(leg.kind)?[]:[...(from>0?[[0,from]]:[]),...(to<1?[[to,1]]:[])];
  const decks=(leg.scenery?.footbridges??[]).map(spec=>({...spec,...frame(leg.mapPoints,spec.at),deckWidthMeters:spec.deckWidthMeters||2.55}));
  const layout=createWorldRoadLayout(leg,heightAt,{junctionRanges:marks,bridges:decks});
  layouts.set(leg.id,layout);
  if(leg.sharedRoad){
    const primary=makeRoadSeamClipper(leg.sharedRoad,layout.chunks.flatMap(c=>c.runs),ratio=>{const r=layout.row(ratio);return [r.a,r.b];});
    clippers.set(leg.id,primary);
    const connector=graph.segments.find(edge=>edge.kind==='gpx-connector'&&edge.from===leg.to&&edge.to===leg.from);
    if(connector){const zone=Math.min(.3,64/connector.lengthMeters);clippers.set(connector.id,primary.forConnector(r=>r<zone||r>1-zone));}
  }
}
// Sand is normally measured from the real rendered terrain (checked separately
// in Chromium); an inclined test plane here checks lateral/axle geometry only.
mergeStreetFanPavement(layouts,streetFanHubs,clippers);
const aprons=new Map([...apronNodes].map(([id,a])=>[id,streetFanHubs.get(id)??{x:a.node.x,y:roadApronHeight(layouts,a.node,a.y,a.radius),z:a.node.y,radius:a.radius}]));
const coast=graph.nodes.find(n=>n.id==='coast-start');
const seaSand=(x,z)=>-.72; // externally measured underlying seabed about -.68 to -.73m on checked plateau
const sandApproaches=new Map([['sahara-dunes', createCoastSandApproach(layouts.get('sahara-dunes'),seaSand,aprons.get('coast-start').y)]]);
const surface=createWorldRideSurface(layouts,{clippers,aprons,groundHeight:seaSand,sandApproaches});




import {planPienzaFanSupport} from '../assets/pienza-fan-support.mjs';
import {createHash} from 'node:crypto';
import test from 'node:test';import assert from 'node:assert/strict';
const hub=streetFanHubs.get('pienza-start');
// Actual virtual source coarse cell and diagnostic dark pixels captured at the
// two F moving apexes. The raw local mesh is not bundled or fetched.
const x0=13374.41860465116,z0=7220.9302325581375,step=62.7906976744186;
const h=[470.05517578125,470.4424133300781,470.4643859863281,463.8410339355469];
const ground=(x,z)=>{const u=(x-x0)/step,v=(z-z0)/step;return u+v<=1?h[0]+(h[1]-h[0])*u+(h[2]-h[0])*v:h[3]+(h[2]-h[3])*(1-u)+(h[1]-h[3])*(1-v);};
const rays=[[[13407.240003036553,472.8364550536101,7232.997162267607],[13412.362038678473,470.3906678881227,7232.666671990717]],[[13407.240003036553,472.8364550536101,7232.997162267607],[13412.071348988931,470.3890361963491,7232.69153238017]],[[13407.240003036553,472.8364550536101,7232.997162267607],[13411.80932396255,470.3875654043141,7232.713941307754]],[[13407.240003036553,472.8364550536101,7232.997162267607],[13412.360951011939,470.391338411678,7232.770565445932]],[[13407.240003036553,472.8364550536101,7232.997162267607],[13412.069200936747,470.38966554188863,7232.790112580506]],[[13407.240003036553,472.8364550536101,7232.997162267607],[13411.806325167214,470.3881582348795,7232.8077251485]],[[13407.240003036553,472.8364550536101,7232.997162267607],[13412.35985449146,470.3920143935068,7232.875304626681]],[[13407.240003036553,472.8364550536101,7232.997162267607],[13412.067036312585,470.39029974275894,7232.889453316107]],[[13407.240003036553,472.8364550536101,7232.997162267607],[13411.803304385545,470.3887554119128,7232.902196586152]],[[13407.240003036553,472.8364550536101,7232.997162267607],[13412.358749008476,470.3926959005293,7232.980899901827]],[[13407.240003036553,472.8364550536101,7232.997162267607],[13412.064854923914,470.3909388553654,7232.989563422271]],[[13407.240003036553,472.8364550536101,7232.997162267607],[13411.800261374858,470.38935698339094,7232.99736321048]],[[13407.240003036553,472.8364550536101,7232.997162267607],[13412.357634452655,470.39338300076463,7233.087361810527]],[[13407.240003036553,472.8364550536101,7232.997162267607],[13412.062656575228,470.39158293698983,7233.090451871586]],[[13407.240003036553,472.8364550536101,7232.997162267607],[13411.797195888887,470.3899629979988,7233.093232723278]],[[13401.603337616336,472.84,7240.568899656509],[13401.597542541134,470.34776558638913,7236.270410266771]],[[13401.603337616336,472.84,7240.568899656509],[13401.604251147655,470.34924226409765,7236.490594231721]],[[13401.603337616336,472.84,7240.568899656509],[13401.610367990632,470.350588684654,7236.691355856912]],[[13401.603337616336,472.84,7240.568899656509],[13401.689442010163,470.3483721295787,7236.276464267697]],[[13401.603337616336,472.84,7240.568899656509],[13401.691918560871,470.3498256142072,7236.497096410736]],[[13401.603337616336,472.84,7240.568899656509],[13401.694175965327,470.35115048214266,7236.698205143545]],[[13401.603337616336,472.84,7240.568899656509],[13401.781981273693,470.34898289545856,7236.282560415944]],[[13401.603337616336,472.84,7240.568899656509],[13401.780167958028,470.35041283691186,7236.503641754744]],[[13401.603337616336,472.84,7240.568899656509],[13401.778515608898,470.35171584361495,7236.705097881348]],[[13401.603337616336,472.84,7240.568899656509],[13401.875167036416,470.34959792828005,7236.288699153173]],[[13401.603337616336,472.84,7240.568899656509],[13401.869005153638,470.35100397090207,7236.510230695011]],[[13401.603337616336,472.84,7240.568899656509],[13401.863391996794,470.3522848030935,7236.712034485089]],[[13401.603337616336,472.84,7240.568899656509],[13401.969006096873,470.35021727291434,7236.294880927291]],[[13401.603337616336,472.84,7240.568899656509],[13401.958436040082,470.3515990553865,7236.516863668539]],[[13401.603337616336,472.84,7240.568899656509],[13401.948810269123,470.35285739503433,7236.719015374855]]];
test('measured two Pienza inner fan gaps gain graded support outside exact rendered pavement only',()=>{const p=planPienzaFanSupport({hub,layouts,clippers,ground});assert(p);console.log(p.stats);const sub=(a,b)=>a.map((v,i)=>v-b[i]),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],dot=(a,b)=>a.reduce((n,x,i)=>n+x*b[i],0);const hit=(o,dir,a,b,c)=>{const u=sub(b,a),v=sub(c,a),h=cross(dir,v),det=dot(u,h);if(Math.abs(det)<1e-8)return Infinity;const f=1/det,s=sub(o,a),t=f*dot(s,h);if(t<0||t>1)return Infinity;const q=cross(s,u),r=f*dot(dir,q);if(r<0||t+r>1)return Infinity;const d=f*dot(v,q);return d>0&&d<=1?d:Infinity;};let minLift=Infinity,maxRayT=0,rayMiss=0;for(const [origin,end] of rays){const v=sub(end,origin);let t=Infinity;for(let i=0;i<p.indices.length;i+=3){t=Math.min(t,hit(origin,v,...p.indices.slice(i,i+3).map(i=>p.vertices[i])));}if(!Number.isFinite(t)){rayMiss++;console.log('uncovered oblique ray',end,p.roadCutter.height(end[0],end[2]));continue;}const point=origin.map((a,i)=>a+t*v[i]);minLift=Math.min(minLift,point[1]-end[1]);maxRayT=Math.max(maxRayT,t);assert(point[1]<hub.y+.10);}console.log({rays:rays.length,rayMiss,minLift,maxRayT});assert.equal(rayMiss,0);assert(minLift>.35);assert(maxRayT<.87);
 let maxSlope=0,checked=0,overlap=0;const area=poly=>Math.abs(poly.reduce((sum,a,i)=>{const b=poly[(i+1)%poly.length];return sum+(a[0]-poly[0][0])*(b[2]-poly[0][2])-(a[2]-poly[0][2])*(b[0]-poly[0][0]);},0))*.5;for(let i=0;i<p.indices.length;i+=3){const q=p.indices.slice(i,i+3).map(i=>p.vertices[i]);const projected=q.map(v=>[v[0],hub.y,v[2]]),free=p.roadCutter.clip(projected).reduce((n,t)=>n+area(t),0);overlap+=Math.max(0,area(projected)-free);const [a,b,c]=q,u=[b[0]-a[0],b[1]-a[1],b[2]-a[2]],v=[c[0]-a[0],c[1]-a[1],c[2]-a[2]],n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];maxSlope=Math.max(maxSlope,Math.hypot(n[0],n[2])/Math.abs(n[1]));for(const [s,t] of [[.33,.33],[.2,.2],[.6,.2],[.2,.6]]){const x=a[0]+u[0]*s+v[0]*t,z=a[2]+u[2]*s+v[2]*t,y=a[1]+u[1]*s+v[1]*t;assert(Math.hypot(x-hub.x,z-hub.z)<13.1);for(const tri of p.triangles){const roadY=triangleHeightAt(...tri,x,z);if(Number.isFinite(roadY))assert(y<roadY-.025,'road overlap/height intrusion');}checked++;}}
 assert(maxSlope<.65,maxSlope);assert(overlap<.00001,overlap);assert(p.stats.maxRaise<1.05);assert.equal(p.heightAt(hub.x,hub.z),undefined);assert.equal(p.heightAt(hub.x+20,hub.z),undefined);console.log({checked,maxSlope,overlap});});
test('changed fan anchors and unrelated worlds do not receive support',()=>{assert.equal(planPienzaFanSupport({hub:{...hub,x:hub.x+2},layouts,clippers,ground}),null);assert.equal(planPienzaFanSupport({hub:{...hub,id:'pienza-finish'},layouts,clippers,ground}),null);});
