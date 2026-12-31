import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {HERRIOT_EDGES,BUTTERTUBS_SOUTH_STATION_SHIFT as shift} from '../assets/james-herriot-world.mjs';
import {HERRIOT_SECONDARY_PILOT,BUTTERTUBS_COMMUNITY_FRONTAGE} from '../assets/james-herriot-secondary-plan.mjs';
import {HERRIOT_PADS} from '../assets/james-herriot-pads.mjs';
import {herriotRelief} from '../assets/james-herriot-terrain.mjs';
import {WORLD_MAP_GRAPH} from '../assets/world-map-graph.js';
import {buildWorldRouteGeometry} from '../assets/world-route-geometry.js';
import {createElevationProfileSampler} from '../assets/world-route-runtime.js';
import {measureHerriotGrades} from './herriot-gradient-audit.mjs';
import {createWorldRoadLayout,createWorldRideSurface} from '../assets/ride-surface.js';
import {makeRoadSamples,makeRoadIndex,fitRoadbed} from '../assets/world-roadbed.js';
import {buildStelvioRoadSupports} from '../assets/stelvio-road-support.js';
import {auditWorldRoadContact} from '../assets/world-road-contact-audit.mjs';
import {herriotCrossingFrames,herriotWaterProtection,shapeBeckHeight} from '../assets/james-herriot-water.mjs';
import {sourceSampler} from '../assets/landscape-objects/placement-context.mjs';
import {herriotPlacementSites} from '../assets/landscape-objects/herriot-placement.mjs';
import fs from 'node:fs';
const source=HERRIOT_EDGES.find(e=>e.id==='herriot-buttertubs-south'),graph=buildWorldRouteGeometry(WORLD_MAP_GRAPH),roads=graph.segments.filter(e=>e.id.startsWith('herriot-')),edge=roads.find(e=>e.id===source.id);
const samplers=new Map(),heightAt=(p,m)=>{if(!samplers.has(p))samplers.set(p,createElevationProfileSampler(p));return samplers.get(p)(m);};
const samples=makeRoadSamples(roads,heightAt),frames=herriotCrossingFrames(samples),at=sourceSampler(samples),hash=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');

test('Buttertubs South preserves exact summit prefix, lower village axis, owner pads, access and frontage',()=>{
 assert.equal(hash(edge.mapPoints.slice(0,15)),'01501d15789cec5f1087fd94282fd1fcea6f0b65d0d24808ff069e3e6cc867ba');
 assert.equal(hash(edge.mapPoints.slice(-206)),'d11fde5b89c55d50146e6b5c76308cf93b11e4511b1ec4e80597fd8209012ba0');
 const group=HERRIOT_SECONDARY_PILOT.filter(p=>p.group==='buttertubs-community');assert.equal(hash(group.map(({station,...p})=>p)),'06919a8d83b3302955633a176a29d5312c48ab7849be664258c47df6267c31a3');
 assert.equal(hash(BUTTERTUBS_COMMUNITY_FRONTAGE),'7f7063089467df2fab8f9c22b47da48e5c2b94ea13fa289f22b0d6526470f293');
 const ownerStations=[715,740,694,706,730,713];group.forEach((p,i)=>assert.equal(p.station,ownerStations[i]+shift));
 const original=[[641,-16664.75818415998,227.68279232183176,-15248.9341621736,.7964042130714468,-.6047646892817483],[670,-16641.68123068217,228.0989202678814,-15266.49697562009,.793565341745066,-.6084850436790017],[694,-16622.740835511242,229.36149832375727,-15281.236305594848,.7833439619766571,-.6215884790073845],[706,-16613.38982640797,230.0881208953778,-15288.756691867558,.7745751437493701,-.6324818943540145],[713,-16607.990780261633,230.48988921009908,-15293.212000509444,.7679397434657953,-.6405220920512333],[715,-16606.456197286057,230.6081426073999,-15294.494592825846,.7658280558004106,-.6430454019343915],[730,-16595.03519744565,231.5309558065306,-15304.218536778968,.7681109688465223,-.6403167493808491],[740,-16587.263612343166,232.15682362379775,-15310.511030359185,.7855388702243999,-.6188123167540974],[820,-16521.005046770464,236.8965139087325,-15355.259865040447,.8511511138026121,-.5249207382763352],[880,-16470.294845902466,240.81934218505808,-15387.320675265339,.8286113190105052,-.5598243313823282]];
 for(const [m,...v] of original){const p=at(edge.id,m+shift);for(const [i,key] of ['x','y','z','tx','tz'].entries())assert.ok(Math.abs(p[key]-v[i])<1e-5,`Station ${m}, ${key}: ${p[key]} != ${v[i]}`);}
 const manifest=JSON.parse(fs.readFileSync(new URL('../assets/landscape-objects/herriot/manifest.json',import.meta.url),'utf8')),sites=herriotPlacementSites(samples,frames,manifest);
 assert.equal(sites.find(p=>p.segment===edge.id&&p.anchor==='wall-670').station,670+shift);assert.equal(sites.find(p=>p.segment===edge.id&&p.anchor==='heather-820').station,820+shift);
 assert.equal(sites.filter(p=>p.segment===edge.id&&p.anchor.startsWith('buttertubs-community-')).length,6);
});

test('South uses real longer contour with only short local grades above ten, no crossings',()=>{
 assert.ok(source.lengthMeters>2560&&source.lengthMeters<2570);assert.equal(source.from,'herriot-buttertubs');assert.equal(source.to,'herriot-hawes');
 const f=measureHerriotGrades(source,1),r=measureHerriotGrades(source,-1);assert.ok(f.peakPercent<=10.3&&f.thresholds[10].longestMeters<=7);assert.ok(r.peakPercent<=12.11&&r.thresholds[10].longestMeters<=17&&r.thresholds[12].longestMeters<=4);
 const points=edge.mapPoints,stations=[0];let m=0,minPad=Infinity,minRadius=Infinity,otherClear=Infinity;
 for(let i=1;i<points.length;i++){const a=points[i-1],p=points[i];m+=Math.hypot(p[0]-a[0],p[1]-a[1]);stations.push(m);assert.ok(Math.abs(heightAt(edge.elevationProfile,m)-herriotRelief(...p))<10.6,`Cut/fill at ${m}`);if(m>42.59598118895926&&m<624.2283227795668+shift){for(const pad of HERRIOT_PADS)minPad=Math.min(minPad,Math.hypot(p[0]-pad.x,p[1]-pad.z));if(m>85)for(const other of roads.filter(e=>e.id!==edge.id))for(const q of other.mapPoints)otherClear=Math.min(otherClear,Math.hypot(p[0]-q[0],p[1]-q[1]));}}
 for(let i=1;i<points.length-1;i++){const [a,b,c]=points.slice(i-1,i+2),ab=Math.hypot(b[0]-a[0],b[1]-a[1]),bc=Math.hypot(c[0]-b[0],c[1]-b[1]),ac=Math.hypot(c[0]-a[0],c[1]-a[1]),t=Math.abs((b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]));if(t>1e-8)minRadius=Math.min(minRadius,ab*bc*ac/(2*t));for(let j=i+1;j<points.length;j++)if(stations[j]-stations[i]>65)assert.ok(Math.hypot(b[0]-points[j][0],b[1]-points[j][1])>49,'nonadjacent route overlap');}
 assert.ok(minRadius>16.3);assert.ok(minPad>70);assert.ok(otherClear>21.5);
});

test('South actual road ribbon contact on three relief grids; native imagery still required',async()=>{
 const neighbour=roads.find(e=>e.id==='herriot-buttertubs-north'),pair=[edge,neighbour],index=makeRoadIndex(samples),surface=createWorldRideSurface(new Map(pair.map(e=>[e.id,createWorldRoadLayout(e,heightAt)]))),natural=(x,z)=>{const raw=herriotRelief(x,z),n=index.nearest(x,z,110);if(!n)return raw;const t=Math.max(0,Math.min(1,(n.d-18)/92)),k=t*t*(3-2*t);return (n.y-.6)*(1-k)+raw*k;};
 for(const step of [40,58,80]){
  const n=Math.ceil(5000/step),size=n*step,cx=-16800,cz=-15000,origin=-size/2,grid=new Float32Array((n+1)**2);for(let z=0;z<=n;z++)for(let x=0;x<=n;x++)grid[z*(n+1)+x]=natural(cx+origin+x*step,cz+origin+z*step);
  fitRoadbed({heights:grid,gridSize:n,worldSize:size,samples:samples.map(p=>({...p,x:p.x-cx,z:p.z-cz}))});
  const ground=(x,z)=>{const fx=(x-cx-origin)/step,fz=(z-cz-origin)/step,ix=Math.min(n-1,Math.max(0,Math.floor(fx))),iz=Math.min(n-1,Math.max(0,Math.floor(fz))),u=Math.max(0,Math.min(1,fx-ix)),v=Math.max(0,Math.min(1,fz-iz));const a=grid[iz*(n+1)+ix],b=grid[(iz+1)*(n+1)+ix],c=grid[iz*(n+1)+ix+1],d=grid[(iz+1)*(n+1)+ix+1];let y=u+v<=1?a+(c-a)*u+(b-a)*v:d+(b-d)*(1-u)+(c-d)*(1-v);for(const f of frames)y=shapeBeckHeight(f,x,z,y);return y;};
  const support=buildStelvioRoadSupports({samples,index,groundHeight:ground,dryLandAt:(x,z)=>herriotWaterProtection(frames,x,z)<=.03});for(const checked of pair){const audit=await auditWorldRoadContact({segment:checked,spacing:4,supports:support,bridges:frames.map(f=>({...f,from:f.station-f.deckLengthMeters/2,to:f.station+f.deckLengthMeters/2})),ground,surface:(ref,lane,out)=>surface.sample(ref,lane,out)});
  assert.equal(audit.checks,checked===edge?3215:3740);assert.equal(audit.missing,0);assert.equal(audit.belowGround,0);assert.equal(audit.uncovered,0);assert.equal(audit.bridge,0);assert.equal(support.filter(s=>s.segmentId===checked.id).reduce((sum,s)=>sum+s.omitted,0),0); }
 }
});




