import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {HELD_ALBULA_GRAPH as WORLD_MAP_GRAPH} from './held-connector-fixture.mjs';
import {buildWorldRouteGeometry} from '../../assets/world-route-geometry.js';
import {makeRoadSamples,makeRoadIndex} from '../../assets/world-roadbed.js';
import {createElevationProfileSampler} from '../../assets/world-route-runtime.js';
import {planAlbulaConnectorGround,mountAlbulaConnectorGround} from '../../assets/albula-runtime/connector-ground.mjs';
const graph=buildWorldRouteGeometry(WORLD_MAP_GRAPH),map=new Map();
const all=makeRoadSamples(graph.segments.filter(s=>!s.mountainCatalogueManaged),(p,m)=>{if(!map.has(p))map.set(p,createElevationProfileSampler(p));return map.get(p)(m)});
const samples=all.filter(p=>p.segmentId==='albula-world-approach'),source=makeRoadIndex(samples),foreign=makeRoadIndex(all.filter(p=>p.segmentId!=='albula-world-approach'));
const grid={x0:-12000,z0:-12000,step:32,nx:750,nz:750};
// Stress field: actual graph plus a *synthetic* coarse host error envelope,
// including the observed 45.4 m center and +/-9 m lane disparity at the cutoff.
// It is not a claim that the entire host terrain matches this fixture.
const coarse=(x,z)=>{const a=source.nearest(x,z,500);if(!a)return 700;
 const r={...a},f=foreign.nearest(x,z,10);
 if(f&&f.d<=6.5)return f.y-.28;
 return r.y-45.4+Math.max(-80,Math.min(80,r.side*4.15));};
let plan;
test('connector stations outside shared Stelvio gateway get host support in a severe synthetic height stress fixture',()=>{
 plan=planAlbulaConnectorGround({samples:all,grid,baseHeight:coarse});
 assert(plan);assert.equal(plan.audit.missing,0);
 let gapMin=Infinity,gapMax=-Infinity,checked=0;
 for(const p of samples)for(const d of [-3.1,-2.2,0,2.2,3.1]){
  const y=plan.heightAt(p.x-p.tz*d,p.z+p.tx*d);assert(Number.isFinite(y));
  if(p.segmentProgressMeters<25)continue;const gap=p.y+.12-y;gapMin=Math.min(gapMin,gap);gapMax=Math.max(gapMax,gap);checked++;
 }
 console.log('Host corridor stress audit',plan.audit,{gapMin,gapMax,checked});
 assert(gapMin>.03&&gapMax<1.2);
 assert(plan.audit.vertices<900000);
 assert.equal(samples[0].segmentProgressMeters,0);assert.equal(samples.at(-1).segmentProgressMeters,9657.027485392828);
});
test('shared cell boundaries are identical and unowned boundary keeps base',()=>{
 assert(plan);
 const {sub,W,fine,cells}=plan;
 for(const c of cells.values()){
  const right=cells.get((c.i+1)+','+c.j),bottom=cells.get(c.i+','+(c.j+1));
  if(right)for(let k=0;k<W;k++)assert(Math.abs(c.heights[k*W+sub]-right.heights[k*W])<.0002);
  if(bottom)for(let k=0;k<W;k++)assert(Math.abs(c.heights[sub*W+k]-bottom.heights[k])<.0002);
  if(!right)for(let k=0;k<W;k++){const x=grid.x0+(c.i+1)*grid.step,z=grid.z0+(c.j*sub+k)*fine;assert(Math.abs(c.heights[k*W+sub]-coarse(x,z))<.0002);}
 }
});
test('protected terrain owner is never replaced and dynamic mesh/height ownership explicitly shared',()=>{
 const p=samples[300],i=Math.floor((p.x-grid.x0)/grid.step),j=Math.floor((p.z-grid.z0)/grid.step);
 const short=all.filter(p=>p.segmentId!=='albula-world-approach'||(p.segmentProgressMeters>samples[298].segmentProgressMeters&&p.segmentProgressMeters<samples[310].segmentProgressMeters));
 const guarded=planAlbulaConnectorGround({samples:short,grid,baseHeight:coarse,protectedCell:(x,z)=>x===i&&z===j});
 assert(!guarded.hole.contains(i,j));assert.equal(guarded.heightAt(p.x,p.z),null);
 const ride=readFileSync(new URL('../../ride.html',import.meta.url),'utf8');
 assert.match(ride,/albulaConnectorGround\.heightAt\(x,z\)/);
 assert.match(ride,/albulaConnectorGround\?\.hole\.contains\(x,z\)/);
 assert.match(ride,/albulaConnectorGround\?\.near\(x,z,cfg\.halfSize\)/);
});


test('actual Three mesh rays hit the exact replacement triangles once at connector lane checkpoints',async()=>{
 const THREE=await import('../../assets/vendor/three/0.160.0/build/three.module.js');
 const parent=new THREE.BufferGeometry(),n=(grid.nx+1)*(grid.nz+1);
 for(const [name,size] of [['color',3],['aMix',2],['aShade',1]])parent.setAttribute(name,new THREE.BufferAttribute(new Float32Array(n*size).fill(.8),size));
 const scene=new THREE.Scene(),material=new THREE.MeshBasicMaterial({side:THREE.DoubleSide});
 const group=mountAlbulaConnectorGround(THREE,scene,material,parent,plan);scene.updateMatrixWorld(true);
 assert(group.children.length<150);
 const ray=new THREE.Raycaster(),down=new THREE.Vector3(0,-1,0);
 for(const station of [100,1000,2827,5000,9000,9506,9508,9656]){
  const p=samples.reduce((a,b)=>Math.abs(a.segmentProgressMeters-station)<Math.abs(b.segmentProgressMeters-station)?a:b);
  for(const lane of [-2.2,0,2.2]){
   const x=p.x-p.tz*lane+.0001,z=p.z+p.tx*lane+.0003,y=plan.heightAt(x,z);
   ray.set(new THREE.Vector3(x,p.y+5,z),down);ray.near=0;ray.far=10;
   const hits=ray.intersectObjects(group.children,false);
   assert.equal(hits.length,1);assert(Math.abs(hits[0].point.y-y)<.006);
  }
 }
 for(const mesh of group.children)mesh.geometry.dispose();material.dispose();parent.dispose();
});