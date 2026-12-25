import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../assets/vendor/three/0.160.0/build/three.module.js';
import {WORLD_MAP_GRAPH} from '../assets/world-map-graph.js';
import {buildWorldRouteGeometry} from '../assets/world-route-geometry.js';
import {createElevationProfileSampler} from '../assets/world-route-runtime.js';
import {connectStreetFanLevels} from '../assets/world-junctions.js';
import {createWorldRoadLayout} from '../assets/ride-surface.js';
import {makeRoadIndex,makeRoadSamples} from '../assets/world-roadbed.js';
import {buildStelvioRoadSupports} from '../assets/stelvio-road-support.js';
import {buildTuscanViaducts,COAST_LEUVEN_VIADUCTS,BAY_EAST_COAST_VIADUCT,BAY_COAST_VIADUCT} from '../assets/tuscan-connector-viaduct.mjs';

const graph=buildWorldRouteGeometry(WORLD_MAP_GRAPH),map=new Map(graph.segments.map(e=>[e.id,e])),samplers=new WeakMap();
const h=(p,d)=>{if(!samplers.has(p))samplers.set(p,createElevationProfileSampler(p));return samplers.get(p)(d);};
connectStreetFanLevels(graph,h);
const samples=makeRoadSamples(graph.segments,h),index=makeRoadIndex(samples);
const ids=['coast-to-track','leuven-city-route','bay-to-pienza-high','coast-east'];
const local=samples.filter(p=>ids.includes(p.segmentId));
const legacyArgs={samples:local,index,groundHeight:(x,z)=>(index.nearest(x,z,24)?.y??0)-1.4,subMeterContactIds:['bay-to-pienza-high'],minGapOverrides:{'bay-to-pienza-high':.15}};
const toMeshes=(chunks,id)=>chunks.filter(c=>c.segmentId===id).map(c=>{const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(c.positions,3));g.setIndex(new THREE.BufferAttribute(c.indices,1));return new THREE.Mesh(g,new THREE.MeshBasicMaterial({side:THREE.DoubleSide}));});
function probe(chunks,id,station,edge=.5){const route=map.get(id),row=createWorldRoadLayout(route,h).row(station/route.lengthMeters),x=row.a[0]+(row.b[0]-row.a[0])*edge,y=row.a[1]+(row.b[1]-row.a[1])*edge,z=row.a[2]+(row.b[2]-row.a[2])*edge;const ray=new THREE.Raycaster(new THREE.Vector3(x,y+1,z),new THREE.Vector3(0,-1,0),0,3);return {y,hit:ray.intersectObjects(toMeshes(chunks,id))[0]};}
function assertSupport(chunks,id,stations){for(const m of stations)for(const edge of [.05,.5,.95]){const {y,hit}=probe(chunks,id,m,edge);assert.ok(hit,`${id} dry ground ${m}/${edge}`);assert.ok(Math.abs(y-hit.point.y)<.2,`${id} ground gap ${m}/${edge}`);}}
function assertNoSupport(chunks,id,stations){for(const m of stations)assert.equal(probe(chunks,id,m).hit,undefined,`${id} earth in deck at ${m}`);}

const coastal=buildTuscanViaducts({samples,index,groundHeight:()=>20,additionalCrossings:COAST_LEUVEN_VIADUCTS}).filter(v=>v.certificationId?.startsWith('coast-leuven-'));
const bay=buildTuscanViaducts({samples,index,groundHeight:()=>-15,portalFootAllowed:()=>true,additionalCrossings:[BAY_EAST_COAST_VIADUCT,BAY_COAST_VIADUCT]}).filter(v=>v.segmentId==='bay-to-pienza-high');

test('expanded coast approaches require both accepted bridges, and deck spans exclude earth supports',()=>{
  assert.equal(coastal.length,2);
  const legacy=buildStelvioRoadSupports(legacyArgs);
  assertNoSupport(legacy,'coast-to-track',[7990,8400,8950]);
  const partial=buildStelvioRoadSupports({...legacyArgs,acceptedCrossings:[coastal[0]]});
  assertNoSupport(partial,'coast-to-track',[7990,8400,8950]);
  const expanded=buildStelvioRoadSupports({...legacyArgs,acceptedCrossings:coastal});
  assertSupport(expanded,'coast-to-track',[7990,8050,8400,8500,8840,8950]);
  assertSupport(expanded,'leuven-city-route',[10680,10730,10775,10850,10900,11180,11240,11315,11370,11445,11500]);
  assertNoSupport(expanded,'coast-to-track',[8100,8150,8180,8212,8240,8260,8320,8630,8660,8697,8720,8750]);
});

test('Bay ground extension requires an accepted oblique bridge; lower Coast stays grounded beyond the crossing',()=>{
  const accepted=bay.find(v=>v.certificationId==='bay-east-coast');
  assert.ok(accepted,'the tested geometry must actually accept the dry portal bridge');
  const legacy=buildStelvioRoadSupports(legacyArgs);
  assertNoSupport(legacy,'coast-east',[540,850,1200]);
  const rejected=buildStelvioRoadSupports({...legacyArgs,acceptedCrossings:[{...accepted,deck:[]}]});
  assertNoSupport(rejected,'coast-east',[540,850,1200]);
  const expanded=buildStelvioRoadSupports({...legacyArgs,acceptedCrossings:bay});
  assertSupport(expanded,'bay-to-pienza-high',[100,1000,1150,1300,1450,1600,1750,1830]);
  assertSupport(expanded,'coast-east',[540,580,620,651.829,680,720,760,810,850,900,930,950,980,1020,1080,1100,1150,1200]);
  assertNoSupport(expanded,'bay-to-pienza-high',[150,250,350,450,500,580,620,660,690,716.29,740,780,820,860,900,1990,2050,2180]);
});

test('new detached Bay corridor receives only bounded dry earth support; original bridges remain gated',()=>{
 const road=samples.filter(p=>p.segmentId==='bay-to-pienza-high');
 const detour=road.filter(p=>p.segmentProgressMeters>=10400&&p.segmentProgressMeters<=16700);
 const ground=(x,z)=>(index.nearest(x,z,24)?.y??250)-2;
 const args={samples:detour,index,groundHeight:ground,bayPienzaReview:true,subMeterContactIds:['bay-to-pienza-high'],minGapOverrides:{'bay-to-pienza-high':.15}};
 const chunks=buildStelvioRoadSupports(args);assertSupport(chunks,'bay-to-pienza-high',[10480,11200,13400,15100,16580]);
 const denied=buildStelvioRoadSupports({...args,pavementVisible:()=>false});assertNoSupport(denied,'bay-to-pienza-high',[10480,11200,13400,15100,16580]);
 const old=buildStelvioRoadSupports({...args,bayPienzaReview:false});assertNoSupport(old,'bay-to-pienza-high',[10480,11200,13400,15100,16580]);
});
