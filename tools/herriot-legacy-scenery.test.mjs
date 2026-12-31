import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from '../assets/vendor/three/0.160.0/build/three.module.js';
import {HERRIOT_PADS,shapeHerriotPadHeight} from '../assets/james-herriot-pads.mjs';
import {herriotRelief} from '../assets/james-herriot-terrain.mjs';
import {legacyHerriotPlantBlocked,legacyHerriotTreeSlots,legacyGeometryRadius} from '../assets/herriot-legacy-scenery.mjs';
import {createSceneryRetention,densitySlots} from '../assets/scenery-density.mjs';
import {WORLD_MAP_GRAPH} from '../assets/world-map-graph.js';
import {buildWorldRouteGeometry} from '../assets/world-route-geometry.js';
import {createElevationProfileSampler} from '../assets/world-route-runtime.js';
import {makeRoadSamples,makeRoadIndex,roadHalfWidthForKind} from '../assets/world-roadbed.js';
import {ObjectIndex,localPoint} from '../assets/landscape-objects/placement-engine.mjs';
import {createScenePlacementProbe} from '../assets/landscape-objects/scene-placement-probe.mjs';
import {herriotPlacementSites,planHerriotLandscape} from '../assets/landscape-objects/herriot-placement.mjs';
const owners=['askrigg-grocer','darrowby-crossroads-askrigg-west'].map(id=>HERRIOT_PADS.find(p=>p.anchor===id));
const manifest=JSON.parse(fs.readFileSync(new URL('../assets/landscape-objects/herriot/manifest.json',import.meta.url))),graph=buildWorldRouteGeometry(WORLD_MAP_GRAPH),profiles=new Map(graph.segments.map(e=>[e.elevationProfile,createElevationProfileSampler(e.elevationProfile)])),samples=makeRoadSamples(graph.segments,(p,m)=>profiles.get(p)?.(m)??0),physical=samples.filter(p=>p.segmentId.startsWith('herriot-')),index=makeRoadIndex(samples),sites=herriotPlacementSites(physical,[],manifest).filter(s=>owners.some(p=>p.anchor===s.anchor));
const row=p=>[p.x,p.y,p.z,1];

test('legacy plant envelopes honour the real existing 1940 pad and entrance, not a global scenery cut',()=>{
 for(const p of owners){assert.ok(p.access);assert.ok(legacyHerriotPlantBlocked(row(p),0,HERRIOT_PADS));
  for(const u of [-.5,.5])for(const v of [-.5,.5]){const q=localPoint(p,u*p.width,v*p.depth);assert.ok(legacyHerriotPlantBlocked([q.x,p.y,q.z],0,HERRIOT_PADS));}
  const q=localPoint(p,p.width/2+4,0);assert.ok(legacyHerriotPlantBlocked([q.x,p.y,q.z],4,HERRIOT_PADS),'full crown can overlap from outside lot');
  const a=p.access;assert.ok(legacyHerriotPlantBlocked([a.x,a.y,a.z],.5,HERRIOT_PADS));
  assert.equal(legacyHerriotPlantBlocked(row(p),10,[]),false,'unrelated route demand unchanged');
 }
 assert.equal(legacyHerriotPlantBlocked([0,0,0],10,HERRIOT_PADS),false);
});

test('compact legacy tree slots preserve input order and original density slots elsewhere',()=>{
 const rows=[row(owners[0]),[0,0,0,1],row(owners[1]),[100,0,100,1],[-100,0,-100,1]];
 const plain=legacyHerriotTreeSlots(rows,3,[]);assert.equal(plain.count,rows.length);assert.deepEqual([...plain.slots],[...densitySlots(rows.length)]);
 const retained=legacyHerriotTreeSlots(rows,3,HERRIOT_PADS);assert.equal(retained.count,3);assert.equal(retained.slots[0],-1);assert.equal(retained.slots[2],-1);assert.deepEqual([retained.slots[1],retained.slots[3],retained.slots[4]],[...densitySlots(3)]);
 const geo=new THREE.BoxGeometry(2,4,6);assert.ok(Math.abs(legacyGeometryRadius(geo)-Math.sqrt(14))<1e-8);geo.dispose();
 const compact=createSceneryRetention(rows,r=>legacyHerriotPlantBlocked(r,1,HERRIOT_PADS)),visited=[];compact.visit((r,slot,i)=>visited.push([r,slot,i]));assert.equal(visited.length,5);assert.deepEqual(visited.map(x=>x[1]),[-1,0,-1,1,2]);
});

test('actual unchanged scene probe rejects an intersecting legacy instance, source reservation removes it while nonlegacy obstacles still block',()=>{
 const ground=(x,z)=>shapeHerriotPadHeight(x,z,herriotRelief(x,z));
 const create=(omit,staticFixture=false)=>{const scene=new THREE.Scene(),g=new THREE.BoxGeometry(1.4,2,1.4),mat=new THREE.MeshBasicMaterial();for(const p of owners){if(omit&&!staticFixture&&legacyHerriotPlantBlocked(row(p),legacyGeometryRadius(g),HERRIOT_PADS))continue;const m=new THREE.InstancedMesh(g,mat,1);m.name=staticFixture?'Unrelated solid fixture':'Legacy plant witness';m.setMatrixAt(0,new THREE.Matrix4().makeTranslation(p.x,ground(p.x,p.z)+1,p.z));scene.add(m);}
  const probe=createScenePlacementProbe(THREE,scene,{areas:owners.map(p=>({...p,radius:25})),herriotSupport:true}),env={index:new ObjectIndex(),ground,walkGround:ground,water:()=>false,walkMargin:1.5,roadDistance:(x,z)=>{const n=index.nearest(x,z,50);return n?Math.max(0,n.d-(samples[n.i].roadWidthMeters??2*roadHalfWidthForKind(n.kind))/2):100;},obstacleAt:probe};return planHerriotLandscape(sites,physical,manifest,env,'summer');};
 const blocked=create(false);assert.equal(blocked.items.length,0);assert.ok(blocked.decisions.every(d=>d.reason==='existing object or path'));
 const fixed=create(true);assert.equal(fixed.items.length,2,JSON.stringify(fixed.decisions));assert.ok(fixed.decisions.every(d=>d.ok));
 const fixture=create(true,true);assert.equal(fixture.items.length,0);assert.ok(fixture.decisions.every(d=>d.reason==='existing object or path'));
});

test('native reverse obstruction witnesses are excluded from fixed owners, including streamed stones',()=>{
 const observedGrocer=[-15544.57994741363,308.5836620247963,-14850.832516900857,1.7];
 const observedWest=[-15022.019936170636,222.6940714154,-13233.10186863512,.8];
 assert.ok(legacyHerriotPlantBlocked(observedGrocer,1.7,HERRIOT_PADS));
 assert.ok(legacyHerriotPlantBlocked(observedWest,.8,HERRIOT_PADS));
 const ride=fs.readFileSync(new URL('../ride.html',import.meta.url),'utf8');
 const marker=ride.slice(ride.indexOf('/* ---------- streamed roadside reflectors ---------- */'),ride.indexOf('/* ---------- 19th-century touches'));
 assert.match(marker,/legacyHerriotPlantBlocked\(\[sx,sy,sz\],size,activeHerriotPads\)/);
});
