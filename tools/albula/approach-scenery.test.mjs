import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {ALBULA_WORLD_OFFSET as offset} from '../../assets/world-map-graph.js';
import {HELD_ALBULA_GRAPH as WORLD_MAP_GRAPH} from './held-connector-fixture.mjs';
import {buildWorldRouteGeometry} from '../../assets/world-route-geometry.js';
import {makeRoadSamples,makeRoadIndex} from '../../assets/world-roadbed.js';
import {createElevationProfileSampler} from '../../assets/world-route-runtime.js';
import {worldSceneryProfile} from '../../assets/world-scenery.js';
import {planAlbulaConnectorGround,mountAlbulaConnectorGround} from '../../assets/albula-runtime/connector-ground.mjs';
import {planAlbulaApproachScenery,ALBULA_SURVEY_WEST_LOCAL} from '../../assets/albula-runtime/approach-scenery.mjs';
const graph=buildWorldRouteGeometry(WORLD_MAP_GRAPH),map=new Map(),sample=(p,m)=>{if(!map.has(p))map.set(p,createElevationProfileSampler(p));return map.get(p)(m)};
const samples=makeRoadSamples(graph.segments.filter(s=>!s.mountainCatalogueManaged),sample),segment=graph.segments.find(s=>s.id==='albula-world-approach'),src=makeRoadIndex(samples.filter(p=>p.segmentId===segment.id)),roads=makeRoadIndex(samples),grid={x0:-12000,z0:-12000,step:32,nx:750,nz:750};
// Actual physical A graph + actual owner implementation, synthetic coarse
// host test field. Runtime must still use live meshH, tested separately in QA.
const coarse=(x,z)=>{const a=src.nearest(x,z,500);if(!a)return 700;return a.y-.35+.002*a.side;},owner=planAlbulaConnectorGround({samples,grid,baseHeight:coarse}),ground=(x,z)=>owner.heightAt(x,z)??coarse(x,z),nearest=(x,z,r)=>roads.nearest(x,z,r),input={segment,samples,offset,owner,ground,nearest};
const plan=planAlbulaApproachScenery(input),all=[...plan.plants,...plan.rocks];
test('A-only Alpine profile uses shared spruce/larch/grasses/stones, source manifest and exact route stay intact',()=>{
 const raw=JSON.parse(readFileSync(new URL('../../assets/albula-runtime/compiled/compiled.json',import.meta.url)));assert.equal(Math.min(...raw.terrain.tiles.map(t=>t.bounds[0]-raw.origin[0])),ALBULA_SURVEY_WEST_LOCAL);assert.equal(worldSceneryProfile(segment).biome,'alpine');assert.equal(worldSceneryProfile({id:'another-gpx-connector',kind:'gpx-connector'}).biome,'countryside');assert.equal(worldSceneryProfile({id:'stelvio-valley-return'}).biome,'alpine');
 assert(all.length>45&&all.length<=1100);assert(plan.plants.some(p=>['spruce','larch'].includes(p.type)));assert(plan.plants.some(p=>p.type==='grass'));assert(plan.rocks.length>5);assert(all.every(p=>p.edge===segment.id&&p.ownerId===owner.id&&!p.physicalOwner));assert.equal(new Set(all.map(p=>p.id)).size,all.length);assert.equal(segment.lengthMeters,9657.027485392828);assert.deepEqual(plan,planAlbulaApproachScenery(input));console.log('A scenery CPU fixture',plan.audit,all.reduce((a,p)=>(a[p.type]=(a[p.type]??0)+1,a),{}));
});
test('all accepted footprints clear every road, stay in authored owner beyond gateway and before surveyed region',()=>{
 for(const p of all){const r=src.nearest(p.x,p.z,190);assert(r&&r.segmentProgressMeters>=180&&r.segmentProgressMeters<=segment.lengthMeters-2200);assert(p.x+p.radius<offset[0]+ALBULA_SURVEY_WEST_LOCAL-25);const road=nearest(p.x,p.z,30+p.radius);assert(!road||road.d>=7.5+p.radius);const h=owner.heightAt(p.x,p.z);assert(Number.isFinite(h)&&Math.abs(h-ground(p.x,p.z))<.025);assert(p.y<=h&&h-p.y<1.6);}
 assert(plan.audit.worstRootSlope<=.6);assert.deepEqual(planAlbulaApproachScenery({...input,ground:()=>10000}).plants,[]);assert.deepEqual(planAlbulaApproachScenery({...input,segment:{...segment,physicalGeometryRevision:'albula-connector-B-diagnostic'}}).plants,[]);assert.deepEqual(planAlbulaApproachScenery({...input,segment:{...segment,id:'foreign'}}).plants,[]);
 const locked=planAlbulaApproachScenery({...input,protectedLand:()=>true});assert.equal(locked.audit.accepted,0);const occupied=planAlbulaApproachScenery({...input,existing:all});assert.equal(occupied.audit.accepted,0);
});
test('accepted roots have exact actual CPU mesh ray support (synthetic coarse test field)',async()=>{
 const T=await import('../../assets/vendor/three/0.160.0/build/three.module.js'),parent=new T.BufferGeometry(),n=(grid.nx+1)*(grid.nz+1);
 for(const [name,size] of [['color',3],['aMix',2],['aShade',1]])parent.setAttribute(name,new T.BufferAttribute(new Float32Array(n*size).fill(.8),size));const scene=new T.Scene(),material=new T.MeshBasicMaterial({side:T.DoubleSide}),root=mountAlbulaConnectorGround(T,scene,material,parent,owner);scene.updateMatrixWorld(true);
 const ray=new T.Raycaster(),down=new T.Vector3(0,-1,0);for(const p of all.filter((_,i)=>i%Math.max(1,Math.floor(all.length/24))===0)){const x=p.x+.00001,z=p.z+.00003,h=owner.heightAt(x,z);ray.set(new T.Vector3(x,h+3,z),down);ray.far=6;const hits=ray.intersectObjects(root.children,false);assert.equal(hits.length,1);assert(Math.abs(hits[0].point.y-h)<.006);}
 for(const mesh of root.children)mesh.geometry.dispose();material.dispose();parent.dispose();
});
