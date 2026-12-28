import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {makeSimulatedStations,loadSimulatedRoute} from '../assets/simulated-routes.mjs';
import {SIMULATED_EXTRA_ROUTES} from '../assets/simulated-route-catalogue.mjs';
import {createStandaloneGradeSampler} from '../assets/ride-load-transition.js';
import {smoothStationGrade} from '../assets/bounded-source-ribbon.mjs';
import {planSimulatedCutWidths} from '../assets/simulated-road-structures.mjs';
import {makeRoadIndex} from '../assets/world-roadbed.js';
import {createRibbonRideSurface} from '../assets/ride-surface.js';
const fetcher=async url=>({ok:true,json:async()=>JSON.parse(await readFile(url,'utf8'))});
const close=(a,b,tol=1e-7)=>assert(Math.abs(a-b)<tol,`${a} != ${b}`);

test('nonuniform road: map endpoints and interpolate exact rows, position, elevation and grade',()=>{
 const road=[[0,0,0],[3,0,0],[3,7,7],[13,7,7]],m=makeSimulatedStations(road,40);
 close(m.horizontalLengthM,20);close(m.stationAtRow(1),6);close(m.stationAtRow(2),20);
 close(m.rowAtStation(13),1.5);close(m.elevationAt(13),3.5);close(m.gradeAt(13,10),100);
 assert.equal(m.rowAtStation(-1),0);assert.equal(m.rowAtStation(100),3);
 const rev=makeSimulatedStations([...road].reverse(),40);
 for(const d of [0,5,13,22,35,40]){close(rev.rowAtStation(40-d),3-m.rowAtStation(d));close(rev.elevationAt(40-d),m.elevationAt(d));close(rev.gradeAt(40-d),-m.gradeAt(d));}
 assert.throws(()=>makeSimulatedStations([[0,0,0],[0,2,0]],10),/station/i);
});

test('all 56 virtual simulations maintain declared distance, invertible stations and road elevations',async()=>{
 const index=await fetcher(new URL('../assets/simulated-routes/index.json',import.meta.url)).then(r=>r.json());
 for(const {id} of [...index.routes,...SIMULATED_EXTRA_ROUTES]){
  const {road,simulation,stations:m}=await loadSimulatedRoute(id,{fetcher});const L=simulation.distanceMeters;
  assert.equal(m.lengthM,L);assert.equal(m.rowAtStation(0),0);assert.equal(m.rowAtStation(L),road.length-1);
  close(m.stationAtRow(road.length-1),L);close(m.elevationAt(0),road[0][1]);close(m.elevationAt(L),road.at(-1)[1]);
  let prev=-1,sum=0;for(let i=0;i<road.length;i++){const s=m.stationAtRow(i);assert(s>prev,`${id}: row ${i}`);prev=s;close(m.rowAtStation(s),i,1e-6);close(m.elevationAt(s),road[i][1],1e-6);if(i)sum+=Math.max(0,road[i][1]-road[i-1][1]);}
  assert(Math.abs(sum-simulation.ascentMeters)<3,`${id}: ascent changed`);
  for(let i=1;i<20;i++){const s=i*L/20,r=m.rowAtStation(s);close(m.stationAtRow(r),s,1e-6);assert(Number.isFinite(m.gradeAt(s)));}
 }
});

test('known Marmotte grade transition samples follow physical chainage rather than uniform rows',async()=>{
 // Cuines repair shifted published chainage: match the original 152332.1m
 // world-coordinate on the corrected axis (horizontal residual <1e-12m).
 // Preserve the same physical grade transition and assertions, not a stale station.
 for(const [id,d] of [['sim-combo-marmotte-croix-huez',154762.8],['sim-combo-marmotte-glandon-huez',152044.545]]){
  const {road,simulation,stations:m}=await loadSimulatedRoute(id,{fetcher});const L=simulation.distanceMeters;
  const old=createStandaloneGradeSampler(road.map(([x,y,z])=>({x,y,z})),L);
  assert(old(d)>7);assert(m.gradeAt(d)<-7);assert.equal(m.lengthM,L);
  const opts={lengthM:L,loop:false,windowM:24,gridM:3};
  assert(smoothStationGrade(old,opts)(d)>7);assert(smoothStationGrade(m.gradeAt,opts)(d)<-7);
 }
});

test('road contact, index and cut clearance use one row and inverse station in both directions',()=>{
 const road=[[0,0,0],[10,1,0],[70,7,0],[100,10,0]];
 for(const path of [road,[...road].reverse()]){
  const m=makeSimulatedStations(path,100),points=path.map(([x,y,z],i)=>({x,y,z,segmentId:'simulated',segmentProgressMeters:m.stationAtRow(i)}));
  const index=makeRoadIndex(points),surface=createRibbonRideSurface([{from:0,to:1,steps:path.length-1}],r=>{
   const [x,y,z]=path[Math.round(r*(path.length-1))];return {a:[x,y,z-3.5],b:[x,y,z+3.5],aLane:-3.5,bLane:3.5};
  });
  for(const s of [0,5,20,45,65,90,100]){
   const row=m.rowAtStation(s),contact=surface.sample(row/(path.length-1),0,.3,{});
   close(contact.y,m.elevationAt(s));close(index.nearest(contact.x,contact.z,4).segmentProgressMeters,s);
  }
  const rights=points.map(()=>({x:0,z:1})),mapStation=m.stationAtRow;
  const widths=planSimulatedCutWidths(points,rights,()=>9,()=>({d:0,segmentProgressMeters:mapStation(1)+20}),100,mapStation);
  assert(widths.right[1]>4.05,'nearby same-road shoulder should not be cut merely from station mismatch');
 }
});

test('ride runtime uses the simulation-only map for progress, grade, road structures, detail and ETA',async()=>{
 const html=await readFile(new URL('../ride.html',import.meta.url),'utf8');
 for(const phrase of ['SIM_ROUTE ? (d1091Profile?.stations??real.stations) : null', 'SIM_ROUTE ? simulatedStations.gradeAt', 'if(SIM_ROUTE)return simulatedRenderStations.rowAtStation(s)', 'if(SIM_ROUTE)return simulatedStations.elevationAt(s)', 'segmentProgressMeters:simulatedStations.stationAtRow(i)', 'segmentProgressMeters:simulatedRenderStations.stationAtRow(i)', 'LEN,simulatedRenderStations.stationAtRow,{loop:SIM_LOOP,shoulderAtRow:', 'Math.round(simulatedRenderStations.rowAtStation(p.segmentProgressMeters))', 'if(SIM_ROUTE)return simulatedStations.elevationAt(driven)', 'SIM_ROUTE?simulatedRenderStations.stationAtRow(b)'])assert(html.includes(phrase),phrase);
 assert(html.includes('renderRowAtStation(s)/(N-1)'),'contact uses mapped rendered row ratio');
 assert(html.includes('fraction = renderRowAtStation(pos)'),'corner preview uses same station map');
 assert(html.includes('sourceElevationAt(distance)??routePolylineElevation'),'climb detail follows shared elevation');
 assert(html.includes('sourceElevationAt(ratioAlong*profileLength)'),'overview follows shared elevation');
});
