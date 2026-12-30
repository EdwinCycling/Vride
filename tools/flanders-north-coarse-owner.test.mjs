import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../assets/vendor/three/0.160.0/build/three.module.js';
import {createFlandersNorthCoarseOwner} from '../assets/flanders-north-coarse-owner.mjs';
const step=54000/828,grid={x0:-27000,z0:-27000,step,nx:828,nz:828},X=grid.x0+557*step,Z=grid.z0+489*step,edge=Z+step;
// Exact native measured triangle, with arbitrary fixture fourth corner. The
// unobserved input is not hardcoded into production: actual baseMeshH owns it.
const a=80,b=76.50083923339844,c=63.05943298339844,d=56.82958221435547;
const coarse=(x,z)=>{const u=(x-X)/step,v=(z-Z)/step;return u+v<=1?a+(d-a)*u+(b-a)*v:c+(b-c)*(1-u)+(d-c)*(1-v);};
const field={hole:{minX:546,maxX:561,minZ:490,maxZ:505,z0:edge},heightAt:(x,z)=>coarse(x,edge)-.24*(z-edge)},args={field,coarseGrid:grid,coarseHeightAt:coarse};
test('native far north witness query uses unchanged actual parent triangle at both measured points',()=>{
 const o=createFlandersNorthCoarseOwner(args);assert(o);assert.equal(o.col,557);assert.equal(o.row,489);
 for(const [x,z,y] of [[9338.085301133076,4955.971957155036,73.97542781910917],[9351.869755333842,4955.861301445108,71.12387666051534],[9362.733652035495,4953.5345294014605,68.66256154395002]])assert(Math.abs(o.heightAt(x,z)-y)<.0001);
 const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute([X,a,Z,X,b,edge,X+step,c,edge,X+step,d,Z],3));geo.setIndex([0,1,3,1,2,3]);const mat=new T.MeshBasicMaterial({side:T.DoubleSide}),mesh=new T.Mesh(geo,mat),ray=new T.Raycaster();mesh.updateMatrixWorld(true);
 for(let j=1;j<12;j++)for(let i=1;i<12;i++){const x=X+i*step/12,z=Z+j*step/12,y=o.heightAt(x,z);ray.set(new T.Vector3(x,y+5,z),new T.Vector3(0,-1,0));ray.far=10;const hit=ray.intersectObject(mesh)[0];assert(hit);assert(Math.abs(hit.point.y-y)<.0005);}
 assert.equal(o.heightAt(X-.001,Z),null);assert.equal(o.heightAt(X+step,Z+.5),null);assert.equal(o.heightAt(X+.5,edge),null);assert.equal(o.heightAt(X+.5,Z-.001),null);assert.equal(o.heightAt(NaN,Z),null);
 geo.dispose();mat.dispose();
});
test('fails closed outside native source owner and if triangulated source or fine rim changed',()=>{
 assert.equal(createFlandersNorthCoarseOwner({...args,coarseHeightAt:()=>70}),null);
 assert.equal(createFlandersNorthCoarseOwner({...args,coarseGrid:{...grid,step:60}}),null);
 assert.equal(createFlandersNorthCoarseOwner({...args,field:{...field,hole:{...field.hole,z0:edge+1}}}),null);
 assert.equal(createFlandersNorthCoarseOwner({...args,field:{...field,heightAt:(x,z)=>coarse(x,edge)}}),null);
});
