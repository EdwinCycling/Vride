import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../assets/vendor/three/0.160.0/build/three.module.js';
import {buildFlandersCorridorTerrain} from '../assets/flanders-corridor-terrain.mjs';
import {createScenePlacementProbe} from '../assets/landscape-objects/scene-placement-probe.mjs';

// The actual production corridor builder, matching the native 285 x 285 cell
// topology (81,796 vertices / 487,350 indices). Deterministic road/profile
// fixture exercises the two mounted source owners, slopes, boundaries and gaps.
const chain=(y,z,offset=0)=>Array.from({length:501},(_,i)=>({x:8700+i*2.4,z:z+Math.sin(i/50)*3,y:y+i*.02,segmentId:'tuesday-flanders-route',kind:'gpx-route',segmentProgressMeters:offset+i*2.4,tx:1,tz:0}));
const args={THREE:T,noise:{fbm:(x,z)=>.4+.3*Math.sin(x*z)},coarseHeightAt:(x,z)=>-25+x*.001+z*.002,coarseGrid:{x0:-20000,z0:-20000,step:51,nx:1000,nz:1000},worldSamples:[...chain(103.5,6630),...chain(44,5477,8000)]};

test('exact Flanders corridor vertical acceleration preserves actual triangle/side/boundary semantics',()=>{
 const terrain=buildFlandersCorridorTerrain(args),scene=new T.Scene(),mat=new T.MeshBasicMaterial(),meshes=terrain.mount(scene,mat);
 assert.equal(meshes.length,2);const areas=[],coords=[];
 for(const m of meshes){const g=m.geometry,p=g.attributes.position;assert.equal(p.count,81796);assert.equal(g.index.count,487350);g.computeBoundingBox();const {min,max}=g.boundingBox;areas.push({x:(min.x+max.x)/2,z:(min.z+max.z)/2,radius:600});
  // Vertex, edge, cell-interior, sloped and near tile-boundary witnesses.
  for(const [u,v] of [[0,0],[.001,.001],[.01,.5],[.1,.2],[.2,.3],[.3,.7],[.4,.4],[.5,.5],[.6,.6],[.7,.3],[.9,.9],[.99,.5],[1,1],[1,.5],[.5,1]]){
   const x=min.x+(max.x-min.x)*u,z=min.z+(max.z-min.z)*v,h=terrain.heightAt(x,z);assert(Number.isFinite(h));
   for(const [lo,hi] of [[h-.25,h+.25],[h-.3,h-.1],[h+.1,h+.25]])coords.push([x,z,lo,hi]);
  }
  for(const k of [1,286,287,10000,p.count-2]){const x=p.getX(k),z=p.getZ(k),y=p.getY(k);coords.push([x,z,y-.01,y+.01],[x,z,y,y+.025]);}
  coords.push([min.x-.1,min.z,0,500],[max.x+.1,max.z,0,500]);
 }
 for(const side of [T.FrontSide,T.BackSide,T.DoubleSide]){
  mat.side=side;
  const slow=createScenePlacementProbe(T,scene,{areas,accelerate:false}),fast=createScenePlacementProbe(T,scene,{areas});
  let hits=0,misses=0;for(const q of coords){const old=slow(...q),actual=fast(...q);assert.equal(actual,old,JSON.stringify({side,q}));if(old)hits++;else misses++;}
  if(side!==T.BackSide)assert(hits>0);assert(misses>0);assert.equal(fast.stats().acceleratedMeshes,2);assert(fast.stats().acceleratedQueries>0);assert(fast.stats().triangleTests>0);
 }
 // The exact name alone never bypasses transform/material/geometry guards.
 meshes[0].position.x+=1.25;scene.updateMatrixWorld(true);
 const transformed=createScenePlacementProbe(T,scene,{areas:[areas[0]]}); const old=createScenePlacementProbe(T,scene,{areas:[areas[0]],accelerate:false});
 for(const q of coords.slice(0,40)){const p=[q[0]+1.25,q[1],q[2],q[3]];assert.equal(transformed(...p),old(...p));}
 assert.equal(transformed.stats().acceleratedMeshes,0);
 for(const m of meshes)m.geometry.dispose();mat.dispose();
});
