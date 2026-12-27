import test from 'node:test';import assert from 'node:assert/strict';
import * as T from '../assets/vendor/three/0.160.0/build/three.module.js';
import {makeFencePavementGuard,planGenericFencePanel,mountGenericFencePanels} from '../assets/generic-fence-panels.mjs';
import {readFileSync} from 'node:fs';
function mesh(points,closed=false){
 const edge=points.map((p,i)=>{const a=points[closed?(i+points.length-1)%points.length:Math.max(0,i-1)],b=points[closed?(i+1)%points.length:Math.min(points.length-1,i+1)],n=Math.hypot(b.x-a.x,b.z-a.z);const x=-(b.z-a.z)/n*3.5,z=(b.x-a.x)/n*3.5;return [[p.x-x,p.y,p.z-z],[p.x+x,p.y,p.z+z]]});
 const rows=closed?[...edge,edge[0]]:edge,geo=new T.BufferGeometry(),indices=[];for(let i=0;i<rows.length-1;i++)indices.push(2*i,2*i+1,2*i+2,2*i+1,2*i+3,2*i+2);
 geo.setAttribute('position',new T.Float32BufferAttribute(rows.flat(2),3));geo.setIndex(indices);return new T.Mesh(geo,new T.MeshBasicMaterial({side:T.DoubleSide}));
}
const v=(x,z,y=20)=>new T.Vector3(x,y,z),flat=()=>20;
const input=(road,x,z,tx,tz,ground=flat,roadY=20)=>({x,z,tx,tz,roadY,ground,clear:makeFencePavementGuard(T,road)});
function assertRendered(road,panels,ground){
 const scene=new T.Scene(),rendered=mountGenericFencePanels(T,scene,panels,new T.MeshStandardMaterial()),[posts,rails]=rendered;
 assert.equal(posts.count,panels.length*2);assert.equal(rails.count,panels.length*2);scene.updateMatrixWorld(true);
 const ray=new T.Raycaster(),down=new T.Vector3(0,-1,0),m=new T.Matrix4();let postsChecked=0,railSamples=0;
 function offRoad(p){ray.set(new T.Vector3(p.x,5000,p.z),down);assert.equal(ray.intersectObject(road,false).length,0,`pavement intrusion at ${p.toArray()}`);}
 for(let j=0;j<posts.count;j++){
  posts.getMatrixAt(j,m);
  for(const x of [-.055,0,.055])for(const z of [-.055,0,.055]){
   const bottom=new T.Vector3(x,-.125,z).applyMatrix4(m),delta=ground(bottom.x,bottom.z)-bottom.y;
   assert.ok(delta>=.054&&delta<=.196,`foot embedding ${delta}`);offRoad(bottom);postsChecked++;
  }
  rails.getMatrixAt(j,m);const box=rails.geometry.boundingBox??(rails.geometry.computeBoundingBox(),rails.geometry.boundingBox);
  for(let i=0;i<=64;i++)for(const z of [-.025,0,.025])for(const y of [-.04,.04]){const p=new T.Vector3(-.5+i/64,y,z).applyMatrix4(m);offRoad(p);assert.ok(p.y-ground(p.x,p.z)>.23);railSamples++;}
 }
 return {postsChecked,railSamples};
}
test('footprint clearance: centre alone is clear but rail end intersects another paved bend',()=>{
 // A 90° returning branch across the extended panel. Centre test is
 // outside the paved triangles; an angled miter eats the far end.
 const road=mesh([v(-20,0),v(20,0),v(20,20),v(4.5,20),v(4.5,7.5)]);
 const guard=makeFencePavementGuard(T,road);
 assert.equal(guard({x:0,z:7.6},{x:0,z:7.6},.1),true);
 assert.equal(guard({x:-1.5,z:7.6},{x:1.5,z:7.6},.3),false);
 assert.equal(planGenericFencePanel(input(road,0,7.6,1,0)),null);
});
test('full emitted panels on sloped straight and bend: vertical feet stay buried and top rails pitch',()=>{
 const road=mesh([v(-30,0),v(24,0),v(40,18)]),ground=(x,z)=>20+.18*x+.03*z;
 const panels=[[-4,7.6,1,0],[1,7.6,1,0],[31,-3,1,.6]].map(([x,z,tx,tz])=>planGenericFencePanel(input(road,x,z,tx,tz,ground,ground(x,z)))).filter(Boolean);
 assert.ok(panels.length>=2);const result=assertRendered(road,panels,ground);assert.ok(result.postsChecked>=36&&result.railSamples>=1500);
 const oldBottom=ground(0,7.6)-.125,oldLowerFoot=ground(-1.5,7.6);assert.ok(oldBottom-oldLowerFoot>.10,'old centre anchoring would float');
});
test('reject missing or unstable full foot contact and excessive pitch',()=>{
 const road=mesh([v(-10,0),v(10,0)]);
 assert.equal(planGenericFencePanel(input(road,0,7.6,1,0,(x,z)=>x< -1.53?NaN:20)),null);
 assert.equal(planGenericFencePanel(input(road,0,7.6,1,0,(x,z)=>Math.abs(x)<.1?20.4:20)),null);
 assert.equal(planGenericFencePanel(input(road,0,7.6,1,0,(x,z)=>20+.3*x)),null);
});
// Actual production procedural centreline formula and sampling, independent
// analytic local ground fixture. Real terrain contact is checked separately in
// the normal browser; these tests exercise real emitted Three mesh geometry.
for(const variant of ['valley','live-1','live-5'])test(`production ${variant} curve: actual emitted footprint`,()=>{
 const live=variant.startsWith('live'),seed=Number(variant.split('-')[1]??0),ctrl=[];
 for(let i=0;i<22;i++){
  const a=i/22*Math.PI*2,r=live?460+110*Math.sin(a*3+seed)+65*Math.sin(a*5+seed*1.7)+35*Math.sin(a*7+seed*2.3):430+110*Math.sin(a*3+.6)+60*Math.sin(a*5+2.1);
  const y=live?40+16*Math.sin(a*2+seed)+4*Math.sin(a*5+seed*1.2):40+16*Math.sin(a*2+1)+4*Math.sin(a*5);
  ctrl.push(new T.Vector3(Math.cos(a)*r,y,Math.sin(a)*r));
 }
 const curve=new T.CatmullRomCurve3(ctrl,true,'centripetal');curve.arcLengthDivisions=4000;const len=curve.getLength(),n=Math.floor(len/1.5);
 const points=Array.from({length:n},(_,i)=>curve.getPointAt(i/n)),tangents=Array.from({length:n},(_,i)=>curve.getTangentAt(i/n)),road=mesh(points,true),clear=makeFencePavementGuard(T,road),all=[];
 // A local plane with slope representative of the visible pasture. Exact
 // production panel points and bend geometry, no production terrain claim.
 const step=Math.max(8,Math.floor(n/22));
 for(let i=6;i<n-12&&all.length<84;i+=step){const p=points[i],t=tangents[i],norm=Math.hypot(t.x,t.z),side=i%2===0?1:-1;
  const ground=(x,z)=>p.y+(x-p.x)*.045+(z-p.z)*.035;
  const panels=[];for(let seg=0;seg<6&&all.length+panels.length<84;seg++){
   const x=p.x-t.z/norm*side*7.6+t.x*seg*3.15,z=p.z+t.x/norm*side*7.6+t.z*seg*3.15;
   const panel=planGenericFencePanel({x,z,tx:t.x,tz:t.z,roadY:p.y,ground,clear});if(!panel)break;panels.push(panel);
  }
  if(panels.length){if(all.length<6)assertRendered(road,panels.slice(0,2),ground);all.push(...panels);}
 }
 assert.ok(all.length>=60,`${variant}: ${all.length} panels`);
});
test('runtime scope prevents generic placement on source-backed, world or track owners; LOD stays paired and SW caches import',()=>{
 const ride=readFileSync(new URL('../ride.html',import.meta.url),'utf8'),sw=readFileSync(new URL('../sw.js',import.meta.url),'utf8');
 assert.match(ride,/function refreshGenericPastureFences\(\)\{\s*if\(WORLD_ROUTE\|\|TRACK_ROUTE\|\|real\|\|XMAS\)return;[\s\S]*?makeFencePavementGuard\(THREE,road\)/);
 assert.match(ride,/mountGenericFencePanels\(THREE,scene,fenceSpots,material\);\s*for\(const mesh of genericPastureFenceMeshes\)\{const maxCount=mesh.count;sceneryLodTargets.push\(\{mesh,maxCount,kind:'prop',groupSize:2\}\)/);assert.match(ride,/function rebuildLiveRoute\(\)[\s\S]*?refreshGenericPastureFences\(\);\s*applyLiveLandscape\(\)/);
 assert.ok(sw.includes('/assets/generic-fence-panels.mjs?v=1'));
});
