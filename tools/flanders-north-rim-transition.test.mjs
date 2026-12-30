import test from 'node:test';
import assert from 'node:assert/strict';
import {routeFixture} from './placement-route-fixtures.mjs';
import {makeRoadIndex} from '../assets/world-roadbed.js';
import {planFlandersNorthRimTransition,createFlandersNorthRimMesh} from '../assets/flanders-north-rim-transition.mjs';
import * as T from '../assets/vendor/three/0.160.0/build/three.module.js';
const step=54000/828,grid={x0:-27000,z0:-27000,step,nx:828,nz:828},X=grid.x0+559*step,Z=grid.z0+489*step,edge=Z+step;
// Exact native .17 visible triangle vertices. The far corner not hit by native
// rays is a bounded fixture value, never supplied to production. All witnessed
// points are in the measured upper triangle with its exact three values.
const levels=[[77,105.2530517578125,72.160179],[70.97123718261719,67.764892578125,71.564507]];
const coarse=(x,z)=>{const fx=Math.max(0,Math.min(2,(x-X)/step)),v=Math.max(0,Math.min(1,(z-Z)/step)),i=Math.min(1,Math.floor(fx)),u=fx-i,a=levels[0][i],b=levels[1][i],c=levels[1][i+1],d=levels[0][i+1];return u+v<=1?a+(d-a)*u+(b-a)*v:c+(b-c)*(1-u)+(d-c)*(1-v);};
const field={hole:{minX:546,maxX:561,minZ:490,maxZ:505,x0:grid.x0+546*step,x1:grid.x0+561*step,z0:edge,z1:grid.z0+505*step},heightAt:(x,z)=>coarse(x,edge)+.00031*(z-edge)};
const f=routeFixture('scenic-flanders-border'),worldSamples=f.points,roads=makeRoadIndex(worldSamples),args={field,coarseHeightAt:coarse,coarseGrid:grid,worldSamples};
test('native witness collar joins two exact coarse cells, bounds correction and preserves source-road footprint',t=>{
 const p=planFlandersNorthRimTransition(args);assert(p);assert.equal(p.audit.cells,2);assert(p.audit.maxDelta>1&&p.audit.maxDelta<=5.5);assert(p.audit.witnessSlope.outside>.5&&Math.abs(p.audit.witnessSlope.inside)<.01);assert(p.audit.minRoadDistance>=p.audit.guard);assert(p.audit.changed>20);
 assert.equal(p.contains(559,489),true);assert.equal(p.contains(560,489),true);assert.equal(p.contains(558,489),false);assert.equal(p.contains(559,490),false);
 for(let t=0;t<=100;t++){const u=t/100,x=p.x0+(p.x1-p.x0)*u,z=p.z0+(p.z1-p.z0)*u;for(const [a,b] of [[x,p.z0],[x,p.z1],[p.x0,z],[p.x1,z]])assert(Math.abs(p.heightAt(a,b)-coarse(a,b))<.00003);}
 let near=0;for(let j=0;j<=p.gz*2;j++)for(let i=0;i<=p.gx*2;i++){const x=p.x0+i*p.spacing/2,z=p.z0+j*p.spacing/2,d=roads.nearest(x,z,110)?.d??Infinity,before=coarse(x,z),after=p.heightAt(x,z);assert(Number.isFinite(after));assert(after<=before+.00005);assert(before-after<5.501);if(d<=14){near++;assert(Math.abs(after-before)<.00005);}}
 assert(near>0);assert(p.audit.witnesses.every(w=>w.before>=w.after-1e-5));assert(p.audit.witnesses.some(w=>w.before-w.after>.2));
 t.diagnostic(JSON.stringify(p.audit));
});
test('unrelated or unconfirmed owner / entirely protected site fail closed',()=>{
 assert.equal(planFlandersNorthRimTransition({...args,field:{...field,hole:{...field.hole,z0:edge+1}}}),null);
 assert.equal(planFlandersNorthRimTransition({...args,coarseHeightAt:()=>70,field:{...field,heightAt:()=>70}}),null);
 assert.equal(planFlandersNorthRimTransition({...args,protectedAt:()=>true}),null);
});

test('new sole collar mesh agrees with exact physical height and joins original parent edges',()=>{
 const p=planFlandersNorthRimTransition(args),obj=createFlandersNorthRimMesh(T,p),scene=new T.Scene(),mat=new T.MeshBasicMaterial({side:T.DoubleSide}),mesh=obj.mount(scene,mat);scene.updateMatrixWorld(true);
 const ray=new T.Raycaster(),up=new T.Vector3(0,-1,0);let checked=0;
 for(let j=0;j<=p.gz;j+=2)for(let i=0;i<=p.gx;i+=2){const x=p.x0+i*p.spacing,z=p.z0+j*p.spacing,y=p.heightAt(x,z);ray.set(new T.Vector3(x,y+5,z),up);ray.near=0;ray.far=10;const hits=ray.intersectObject(mesh,false);if(i===0||j===0||i===p.gx||j===p.gz){ // Float32 edge rounding can move the ray a fraction of a millimetre.
   const src=coarse(x,z);assert(Math.abs(y-src)<.00003);const fx=Math.fround(x),fz=Math.fround(z);assert(Math.abs(p.heightAt(fx,fz)-src)<.003);continue;
  }assert(hits.length);assert(Math.abs(hits[0].point.y-y)<.003);checked++;}
 assert(checked>=100);assert.equal(mesh.name,'Flanders north rim transition collar');assert.equal(mesh.geometry.attributes.position.count,p.heights.length);assert.equal(mesh.geometry.index.count,p.gx*p.gz*6);obj.geometry.dispose();mat.dispose();
});