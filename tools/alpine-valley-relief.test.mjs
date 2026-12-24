import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {applyAlpineValleyRelief,ALPINE_VALLEY_PILOT_EDGES,alpineValleyReliefOffset} from '../assets/alpine-valley-relief.js';
import {WORLD_MAP_GRAPH} from '../assets/world-map-graph.js';
import {WORLD_CIRCUITS,compileWorldCircuit} from '../assets/world-circuits.js';
import {WORLD_TIME_TRIALS} from '../assets/world-time-trials.js';
import {buildWorldRouteGeometry} from '../assets/world-route-geometry.js';
import {makeRoadSamples,makeRoadIndex} from '../assets/world-roadbed.js';
import {createElevationProfileSampler} from '../assets/world-route-runtime.js';
import {terrainHeightAt} from '../assets/world-mountain-terrain.js';
const source=readFileSync(new URL('../ride.html',import.meta.url),'utf8');
const terrainNoise=new Function(source.slice(source.indexOf('const hash = (x, y)'),source.indexOf('const smooth = (a, b, x)'))+'\nreturn {fbm,ridged};')();
test('same Alpine Valley scales, existing graph profiles and trials remain unchanged',()=>{
 assert.deepEqual(ALPINE_VALLEY_PILOT_EDGES,['stelvio-ai-climb','stelvio-ridge-continuation']);
 const graph=buildWorldRouteGeometry(WORLD_MAP_GRAPH),map=new WeakMap();
 const original=JSON.stringify(graph.segments.map(a=>[a.id,a.lengthMeters,a.elevationProfile,a.mapPoints]));
 const samples=makeRoadSamples(graph.segments,(profile,d)=>{
  if(!map.has(profile))map.set(profile,createElevationProfileSampler(profile));
  return map.get(profile)(d);
 });
 const extent=Math.max(16000,Math.ceil((samples.reduce((max,s)=>Math.max(max,Math.abs(s.x),Math.abs(s.z)),0)+2000)*2/2000)*2000);
 const gridSize=760, height=new Float32Array((gridSize+1)**2).fill(380), before=height.slice(), index=makeRoadIndex(samples);
 const stamp=performance.now(), stats=applyAlpineValleyRelief({
  heights:height,gridSize,worldSize:extent,samples,nearest:index.nearest,noise:terrainNoise,
  protectedLand:(x,z)=>x>30000&&z>10000
 });
 const ms=(performance.now()-stamp).toFixed(1);
 assert.ok(stats.raised>100&&stats.lowered>100);
 assert.ok(stats.maxUp<=127&&stats.maxDown<=112);
 assert.ok(stats.protectedDistance>=120&&stats.minAnchorDistance>=160&&stats.maxAnchorDistance<=1300);
 // At any road cross section, all supporting terrain vertices are untouched
 // even on coarser world meshes. Check every sampled leg including off-road.
 for(let i=0;i<samples.length;i+=7){
  const p=samples[i];
  for(const d of [-4.5,0,4.5]){
   const x=p.x-p.tz*d,z=p.z+p.tx*d;
   assert.equal(terrainHeightAt(height,gridSize,extent,x,z),terrainHeightAt(before,gridSize,extent,x,z),p.segmentId+' protected');
  }
 }
 assert.equal(JSON.stringify(graph.segments.map(a=>[a.id,a.lengthMeters,a.elevationProfile,a.mapPoints])),original);
 for(const id of ['tt-stelvio-pass','tt-coast-to-stelvio','tt-remco-coast-stelvio']){
  const t=WORLD_TIME_TRIALS.find(r=>r.id===id);assert.ok(t.edges.includes(ALPINE_VALLEY_PILOT_EDGES[0]),id);
 }
 const route=compileWorldCircuit(graph,WORLD_CIRCUITS.find(c=>c.id==='stelvio'),{includeProfileLegs:true});
 assert.ok(route.legs.some(l=>l.edgeId==='stelvio-ai-climb'));
 console.log('Alpine pilot: '+stats.touched+' vertices; +'+stats.maxUp.toFixed(1)+'/-'+stats.maxDown.toFixed(1)+' m; '+ms+' ms at '+gridSize+'² (Node fixture).');
});
test('foreign routes alone do not get relief; water and explicit excluded land stay identical',()=>{
 const gridSize=160,worldSize=6400,step=worldSize/gridSize,stride=gridSize+1;
 const land=new Float32Array(stride*stride).fill(340);
 const defaultOptions={gridSize,worldSize,heights:land,noise:terrainNoise,nearest:()=>null};
 const samples=Array.from({length:120},(_,i)=>({x:i*15-850,y:458,z:0,segmentProgressMeters:i*15,segmentId:'pienza-route'}));
 assert.equal(applyAlpineValleyRelief({...defaultOptions,samples}).touched,0);
 assert.ok(land.every(v=>v===340));
 const alpine=samples.map(p=>({...p,segmentId:'stelvio-ridge-continuation'}));
 for(let z=0;z<stride;z++)for(let x=0;x<stride;x++){
  const wx=x*step-3200,wz=z*step-3200;
  if(wz<-480&&wx>0)land[z*stride+x]=-3;
 }
 const current=land.slice();
 const results=applyAlpineValleyRelief({...defaultOptions,samples:alpine,protectedLand:(x,z)=>x>0&&z>520});
 assert.ok(results.touched>0);
 for(let z=0;z<stride;z++)for(let x=0;x<stride;x++){
  const wx=x*step-3200,wz=z*step-3200,k=z*stride+x;
  if(wx>0&&(wz<-480||wz>520)||Math.abs(wz)>=1300)assert.equal(land[k],current[k]);
 }
 assert.ok(Number.isFinite(alpineValleyReliefOffset(615,750,terrainNoise)));
});

