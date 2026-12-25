import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../assets/vendor/three/0.160.0/build/three.module.js';
import {buildCoastalReliefField,buildCoastalReliefTerrain} from '../assets/coastal-relief.mjs';
const coarseGrid={x0:-400,z0:-400,step:40,nx:42,nz:25};
const {x0,z0,step,nx,nz}=coarseGrid,W=nx+1;
const coarse=new Float32Array(W*(nz+1));for(let j=0;j<=nz;j++)for(let i=0;i<=nx;i++)coarse[j*W+i]=4+Math.sin(i*.43)*1.5+Math.cos(j*.66)*.7;
function coarseHeightAt(x,z){const fx=(x-x0)/step,fz=(z-z0)/step,i=Math.min(nx-1,Math.max(0,Math.floor(fx))),j=Math.min(nz-1,Math.max(0,Math.floor(fz))),u=fx-i,v=fz-j,k=j*W+i,a=coarse[k],b=coarse[k+W],c=coarse[k+W+1],d=coarse[k+1];return u+v<=1?a+(d-a)*u+(b-a)*v:c+(b-c)*(1-u)+(d-c)*(1-v);}
const samples=Array.from({length:44},(_,i)=>({segmentId:'coast-west',kind:'coast',x:i*20,z:0,y:coarseHeightAt(i*20,0)+.7,segmentProgressMeters:i*20}));
const shore=()=>99,water=(x,z)=>x>380&&x<440&&z>32&&z<55;
const nearest=(x,z)=>({kind:'coast',d:Math.min(Math.abs(z),Math.hypot(x-500,z-40))});
const args={coarseGrid,coarseHeightAt,samples,shore,nearest,water};
test('dry dune relief replaces a bounded coarse-cell tile with finer geometry; preserves actual road and wet terrain, no seam step',()=>{
 const field=buildCoastalReliefField(args);assert.ok(field);
 const {hole,step:fine,heights,width,height,audit,heightAt}=field;
 assert.ok(fine<=3.5); assert.ok(width*height<100000);assert.ok(audit.changed>1000);
 assert.ok(audit.maxRaise>1.8&&audit.maxRaise<=4.6,audit.maxRaise);
 assert.ok(audit.minRoad>=30&&audit.minInland>=34);
 assert.ok(audit.maxDeltaGrade<.231,audit.maxDeltaGrade);assert.ok(audit.maxTotalDeltaGrade<.327,audit.maxTotalDeltaGrade);
 for(let i=0;i<width;i++){const x=hole.x0+i*fine;for(const z of [hole.z0,hole.z1])assert.ok(Math.abs(heightAt(x,z)-coarseHeightAt(x,z))<1e-5);}
 for(let j=0;j<height;j++){const z=hole.z0+j*fine;for(const x of [hole.x0,hole.x1])assert.ok(Math.abs(heightAt(x,z)-coarseHeightAt(x,z))<1e-5);}
 for(let x=0;x<=860;x+=8)for(const z of [-8,-3.5,0,3.5,8,12,22,82,94])assert.ok(Math.abs(heightAt(x,z)-coarseHeightAt(x,z))<1e-5);
 for(let x=390;x<=430;x+=5)for(let z=38;z<=49;z+=3)assert.ok(Math.abs(heightAt(x,z)-coarseHeightAt(x,z))<1e-5);
 assert.equal(heightAt(hole.x0-.01,hole.z0),null);assert.equal(field.deltaAt(20,0),0);assert.equal(field.deltaAt(hole.x0-.1,hole.z0),0);
 assert.deepEqual(buildCoastalReliefField(args).heights,heights);
 assert.equal(buildCoastalReliefField({...args,shore:()=>500}),null);
});
test('rendered replacement geometry uses actual field triangles and matches coarse boundary attributes',()=>{
 const f=buildCoastalReliefTerrain({THREE,...args});assert.ok(f);
 const n=W*(nz+1),base=new THREE.BufferGeometry(),color=new Float32Array(n*3),mix=new Float32Array(n*2),shade=new Float32Array(n).fill(.8),norm=new Float32Array(n*3);
 for(let i=0;i<n;i++){color.set([.65,.85,.55],i*3);norm.set([0,1,0],i*3);}
 base.setAttribute('color',new THREE.BufferAttribute(color,3));base.setAttribute('aMix',new THREE.BufferAttribute(mix,2));base.setAttribute('aShade',new THREE.BufferAttribute(shade,1));base.setAttribute('normal',new THREE.BufferAttribute(norm,3));
 const parent=new THREE.Group(),mesh=f.mount(parent,new THREE.MeshStandardMaterial(),base);assert.equal(mesh.parent,parent);assert.equal(mesh.geometry.attributes.position.count,f.heights.length);assert.equal(mesh.geometry.index.count,(f.width-1)*(f.height-1)*6);
 assert.ok(Math.abs(mesh.geometry.attributes.color.getX(0)-.65)<1e-6);assert.ok(Math.abs(mesh.geometry.attributes.aShade.getX(0)-.8)<1e-6);
 color[3*(f.hole.minZ*W+f.hole.minX)]=.5;f.refresh(base);assert.ok(Math.abs(mesh.geometry.attributes.color.getX(0)-.5)<1e-6);
 assert.ok(mesh.geometry.attributes.normal.array.every(Number.isFinite));
});

test('replacement terrain is sourced by the shared scenery height, masks legacy triangles, and is available offline',async()=>{
 const fs=await import('node:fs/promises');
 const ride=await fs.readFile(new URL('../ride.html',import.meta.url),'utf8'),sw=await fs.readFile(new URL('../sw.js',import.meta.url),'utf8');
 assert.ok(ride.includes('coastalReliefTerrain.heightAt(x,z)'));
 assert.ok(ride.includes('coastalReliefTerrain?.hole.contains(x,z)'));
 assert.ok(ride.includes('coastalReliefTerrain.mount(terrain,terrainMat,tGeo)'));
 assert.ok(ride.includes('coastalReliefTerrain?.refresh(tGeo)'));
 assert.ok(sw.includes('/assets/coastal-relief.mjs?v=1'));
});

test('coarse cells remain exactly aligned at several graphics resolutions',()=>{
 for(const gridStep of [22.7,51.25,94.6]){
  const coarseGrid={x0:-600,z0:-600,step:gridStep,nx:Math.ceil(2200/gridStep),nz:Math.ceil(1400/gridStep)};
  const coarseHeightAt=(x,z)=>3.7+.001*x+.002*z;
  const f=buildCoastalReliefField({...args,coarseGrid,coarseHeightAt});assert.ok(f,gridStep);
  assert.ok(f.step<=3.5);assert.ok(f.audit.vertices<=100000);assert.ok(f.audit.maxTotalDeltaGrade<.327);
  assert.ok(Math.abs((f.hole.x1-f.hole.x0)-(f.width-1)*f.step)<1e-8);
  assert.ok(Math.abs((f.hole.z1-f.hole.z0)-(f.height-1)*f.step)<1e-8);
  for(let i=0;i<30;i++){const t=i/29,x=f.hole.x0+(f.hole.x1-f.hole.x0)*t,z=f.hole.z0+(f.hole.z1-f.hole.z0)*t;
   for(const [a,b] of [[x,f.hole.z0],[x,f.hole.z1],[f.hole.x0,z],[f.hole.x1,z]])assert.ok(Math.abs(f.heightAt(a,b)-coarseHeightAt(a,b))<1e-5);
  }
 }
});
