import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../assets/vendor/three/0.160.0/build/three.module.js';
import {createPineBridgeDeck} from '../assets/pine-stream.js';
for(const [length,width] of [[4.2,2.5],[4.6,2.7]])test(`Pine bridge ${length}: real continuous deck supports both directions and all former plank gaps`,()=>{
 const b={x:83,z:24,tx:.6,tz:.8,deckLengthMeters:length,deckWidthMeters:width},y=10.24;
 const side=new THREE.MeshStandardMaterial(),top=new THREE.MeshStandardMaterial();
 const mesh=createPineBridgeDeck(THREE,b,y,{side,top});mesh.updateMatrixWorld(true);
 const ray=new THREE.Raycaster(),down=new THREE.Vector3(0,-1,0);
 const n=Math.ceil(length/.38),pitch=length/n;
 const positions=[-.5*length+1e-6,.5*length-1e-6];
 for(let i=1;i<n;i++)positions.push(-length/2+i*pitch-.012,-length/2+i*pitch+.012);
 for(let x=-length*.5+.0001;x<length*.5;x+=.0111)positions.push(x);
 for(const direction of [1,-1])for(const along of positions)for(const across of [-width/2+.001,-.3,0,.3,width/2-.001]){
  const a=along*direction,c=across*direction;ray.set(new THREE.Vector3(b.x+b.tx*a-b.tz*c,y+3,b.z+b.tz*a+b.tx*c),down);
  const hits=ray.intersectObject(mesh,false);assert.ok(hits.length>0,`${a},${c}`);assert.ok(hits.every(h=>Math.abs(h.point.y-y)<1e-6));
 }
 for(const along of [-length*.5-.005,length*.5+.005]){ray.set(new THREE.Vector3(b.x+b.tx*along,y+3,b.z+b.tz*along),down);assert.equal(ray.intersectObject(mesh,false).length,0);}
 mesh.geometry.dispose();side.dispose();top.dispose();
});
