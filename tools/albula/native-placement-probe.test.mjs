// CPU-only measured source geometry witness. Bounded query sample; not an actual native browser plan timing.
import test from 'node:test';import {readFileSync} from 'node:fs';import {join} from 'node:path';import {pathToFileURL,fileURLToPath} from 'node:url';import {gunzipSync} from 'node:zlib';import assert from 'node:assert/strict';
const base=fileURLToPath(new URL('../..',import.meta.url)),folder=join(base,'assets/albula-runtime'),json=p=>JSON.parse(readFileSync(p,'utf8'));
const THREE=await import(pathToFileURL(join(base,'assets/vendor/three/0.160.0/build/three.module.js')).href),{pointAt,profileHeight}=await import(pathToFileURL(join(base,'assets/ventoux-runtime/study-model.mjs')).href),{triangleHeight}=await import(pathToFileURL(join(base,'assets/ventoux-runtime/terrain-style.mjs')).href),{createScenePlacementProbe}=await import(pathToFileURL(join(base,'assets/landscape-objects/scene-placement-probe.mjs')).href);
const data=json(join(folder,'compiled/compiled.json')),idx=json(join(folder,'compiled/pack-index.json')),ctx=json(join(folder,'context/terrain.json')),raw=readFileSync(join(folder,'context/terrain.u16')),tiles=new Map(data.terrain.tiles.map(t=>[t.id,t])),grids=new Map(),packs=new Map();
test('actual native road source: 124 shoulder probes reject only physical obstacles and preserve exact static acceleration in either direction',()=>{
const scene=new THREE.Scene(),surfaceMaterial=new THREE.MeshStandardMaterial(),roadMeshes=[],contextMeshes=[];
// Exact native road ribbon topology from addRoad: 1.5m segments, 6.2m width, source profile +.22m.
for(const e of data.edges){e.stations=e.elevationProfile.map(p=>p[0]);const n=Math.max(2,Math.ceil(e.lengthMeters/1.5)),v=[],indices=[],shoulder=[],shoulderIndices=[];
 for(let i=0;i<=n;i++){const d=e.lengthMeters*i/n,p=pointAt(e,d),a=pointAt(e,Math.max(0,d-3)),b=pointAt(e,Math.min(e.lengthMeters,d+3)),dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz)||1,y=profileHeight(e.elevationProfile,d)+.22;for(const side of [-1,1]){v.push(p[0]-dz/l*3.1*side,y,p[1]+dx/l*3.1*side);for(const width of [3.1,3.8])shoulder.push(p[0]-dz/l*width*side,y-.22+(width===3.1?.18:-.14),p[1]+dx/l*width*side);}if(i){const k=i*2;indices.push(k-2,k-1,k,k-1,k+1,k);const q=i*4;shoulderIndices.push(q-4,q-3,q,q-3,q+1,q,q-2,q-1,q+2,q-1,q+3,q+2);}}
 const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(v,3));geo.setIndex(indices);const mesh=new THREE.Mesh(geo,surfaceMaterial);mesh.userData.qaEdge=e.id;scene.add(mesh);roadMeshes.push(mesh);const sg=new THREE.BufferGeometry();sg.setAttribute('position',new THREE.Float32BufferAttribute(shoulder,3));sg.setIndex(shoulderIndices);const sh=new THREE.Mesh(sg,surfaceMaterial);sh.userData.qaEdge=e.id;sh.userData.qaShoulder=true;scene.add(sh);roadMeshes.push(sh);
}
const [west,,east,north]=ctx.bounds,xOrigin=west-data.origin[0],zOrigin=data.origin[1]-north,step=ctx.stepMeters,chunk=8000/step,w=ctx.width,h=ctx.height;
// Exact local 100m context chunks over road-5. Deliberately keep physical geometry that
// the existing renderer's shader masks under resident survey tiles, as createScenePlacementProbe sees it.
const edge=data.edges.find(e=>e.id==='albula-road-5');const chunkKeys=new Set(edge.points.map(p=>`${Math.floor((p[0]-xOrigin)/8000)},${Math.floor((p[1]-zOrigin)/8000)}`));
for(const key of chunkKeys){const [ci,cj]=key.split(',').map(Number),i0=ci*chunk,j0=cj*chunk,endI=Math.min(w-1,i0+chunk),endJ=Math.min(h-1,j0+chunk),mx=xOrigin+(i0+endI)*step/2,mz=zOrigin+(j0+endJ)*step/2,d=Math.hypot(mx,mz),stride=d>35000?4:d>17000?2:1,nx=Math.ceil((endI-i0)/stride)+1,nz=Math.ceil((endJ-j0)/stride)+1;
 const positions=[],indices=[],valid=[];for(let j=0;j<nz;j++)for(let i=0;i<nx;i++){const a=Math.min(endI,i0+i*stride),b=Math.min(endJ,j0+j*stride),q=raw.readUInt16LE((b*w+a)*2);positions.push(xOrigin+a*step,q===65535?0:q/10,zOrigin+b*step);valid.push(q!==65535);}
 for(let j=0;j<nz-1;j++)for(let i=0;i<nx-1;i++){const a=j*nx+i;if(valid[a]&&valid[a+1]&&valid[a+nx]&&valid[a+nx+1])indices.push(a,a+nx,a+1,a+1,a+nx,a+nx+1);}const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));g.setIndex(indices);const mesh=new THREE.Mesh(g,surfaceMaterial);mesh.userData.qaContext=true;scene.add(mesh);contextMeshes.push(mesh);
}
function ground(x,z){const e=data.origin[0]+x,n=data.origin[1]-z,id=`${Math.floor(e/1000)}_${Math.floor(n/1000)+1}`,t=tiles.get(id);if(!t)return null;let g=grids.get(id);if(!g){const m=idx.tiles[id];let b=packs.get(m.pack);if(!b){b=gunzipSync(readFileSync(join(folder,'compiled',m.pack)));packs.set(m.pack,b);}g=new Float64Array(201*201);for(let i=0;i<g.length;i++)g[i]=b.readUInt16LE(m.heightOffset+2*i)/10;grids.set(id,g);}const u=(e-t.bounds[0])/5,v=(t.bounds[3]-n)/5,i=Math.min(199,Math.max(0,Math.floor(u))),j=Math.min(199,Math.max(0,Math.floor(v)));return triangleHeight(g[j*201+i],g[j*201+i+1],g[(j+1)*201+i],g[(j+1)*201+i+1],u-i,v-j);}
// Real corridor sample coordinates, 8m from mapped native centreline, outside the
// physical roadway. No synthetic town/fake object. Source-terrain y as measured;
// roadCutWeight(8) can adjust true ground slightly, so flag comparison as conservative.
const points=[];for(let d=100;d<edge.lengthMeters;d+=150){const a=pointAt(edge,d-3),b=pointAt(edge,d+3),p=pointAt(edge,d),dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz);for(const side of [-1,1]){const x=p[0]-dz/l*8*side,z=p[1]+dx/l*8*side,y=ground(x,z);if(Number.isFinite(y))points.push({station:d,x,z,y,radius:22});}}
assert(points.length>100&&points.length<150);const areas=points.map(p=>({x:p.x,z:p.z,radius:22}));
function probe(name,exclude=[],accelerate=true,queries=points){const t=performance.now(),f=createScenePlacementProbe(THREE,scene,{areas:[...areas,...queries.map(p=>({x:p.x,z:p.z,radius:22}))],exclude,accelerate}),hits=[];for(const p of queries)hits.push(f(p.x,p.z,p.y+(p.low??.05),p.y+(p.high??2.5)));return {name,ms:performance.now()-t,hits,stats:f.stats()};}
const baseProbe=probe('native-current-unnamed-plus-context');for(const m of contextMeshes)m.userData.placementGround=true;
const roadOnly=probe('ground-tagged-native-road-only',[],false);
for(const o of roadMeshes)o.name=o.userData.qaShoulder?'Native surveyed shoulder ribbon':'Native surveyed road ribbon';
const accelerated=probe('native-road-exact-known-surface');assert.deepEqual(roadOnly.hits,accelerated.hits,'Exact acceleration must preserve road collision results');assert.equal(points.length,124);
const falseContext=points.filter((p,i)=>baseProbe.hits[i]&&!roadOnly.hits[i]);assert(falseContext.length>0,'Shader-masked background is not physical placement occupancy');
assert(accelerated.stats.acceleratedMeshes>=1);assert(accelerated.stats.acceleratedQueries>0);assert(accelerated.stats.triangleTests>0);
const backward=probe('reverse-order',[],true,[...points].reverse());assert.deepEqual(backward.hits,[...accelerated.hits].reverse());
// Actual source centreline and shoulder crosses exercise positive hits, rather
// than only empty roadside space. These shoulder strips use the exact ribbon
// construction except the mapped-junction shoulder sink (probes are interior).
const positives=[];for(let d=250;d<edge.lengthMeters-250;d+=250){const q=pointAt(edge,d),a=pointAt(edge,d-3),b=pointAt(edge,d+3),dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz),y=profileHeight(edge.elevationProfile,d);for(const lane of [0,-3.45,3.45])positives.push({x:q[0]-dz/l*lane,z:q[1]+dx/l*lane,y,lane,low:-.2,high:.4});}
const positiveReference=probe('positive-reference',[],false,positives),positiveFast=probe('positive-exact',[],true,positives);
assert.deepEqual(positiveReference.hits,positiveFast.hits);assert(positiveFast.hits.filter(Boolean).length>20,'Real road/shoulder surfaces still reject intersecting placement');assert(positives.some((q,i)=>q.lane!==0&&positiveFast.hits[i]),'At least one actual shoulder hit must remain');
const backwardPositive=probe('positive-reverse',[],true,[...positives].reverse());assert.deepEqual(backwardPositive.hits,[...positiveFast.hits].reverse());
// A genuine physical mesh in the queried scene remains an obstacle. A fixture
// box placed on an actual source coordinate tests collision, not fabricated scenery.
const q=points.find((p,i)=>!accelerated.hits[i]);assert(q);const prop=new THREE.Mesh(new THREE.BoxGeometry(1,2,1),surfaceMaterial);prop.position.set(q.x,q.y+1,q.z);scene.add(prop);const occupied=probe('physical-prop',[],true,[q]);assert.deepEqual(occupied.hits,[true]);
// Transformed mesh with a recognised name must fall back, never bypass obstacle checks.
const tiny=new THREE.Scene(),translated=new THREE.Mesh(roadMeshes.find(m=>m.userData.qaEdge===edge.id&&!m.userData.qaShoulder).geometry,surfaceMaterial);translated.name='Native surveyed road ribbon';translated.position.set(1,0,1);tiny.add(translated);const zq=positives.find(p=>p.lane===0),otherProbe=createScenePlacementProbe(THREE,tiny,{areas:[{x:zq.x+1,z:zq.z+1,radius:50}]});for(let i=0;i<20;i++)assert.equal(otherProbe(zq.x+1,zq.z+1,zq.y-1,zq.y+1),true);assert.equal(otherProbe.stats().acceleratedMeshes,0);
console.log('Native source probe witness',JSON.stringify({shoulderProbes:124,falseContextObstaclesRemoved:falseContext.length,positiveRoadShoulderHits:positiveFast.hits.filter(Boolean).length,measurements:[baseProbe,roadOnly,accelerated].map(({name,ms,stats})=>({name,ms,stats}))}));
for(const m of scene.children)m.geometry?.dispose();surfaceMaterial.dispose();
});
test('visual ground tags exclude only background/transition mesh surfaces, never their actual woodland/prop parents',()=>{
 const root=join(base,'assets/ventoux-runtime'),scene=readFileSync(join(root,'ride-scene.mjs'),'utf8'),context=readFileSync(join(root,'context-scene.mjs'),'utf8'),horizon=readFileSync(join(root,'horizon-scene.mjs'),'utf8'),transfer=readFileSync(join(root,'terrain-transition.mjs'),'utf8');
 assert.match(context,/new T.Mesh\(g,material\);mesh.userData.placementGround=true;group.add\(mesh\)/);assert.match(context,/backdrop.userData.placementGround=true/);assert.doesNotMatch(context,/group.userData.placementGround/);assert.match(horizon,/mesh.userData.placementGround=true/);assert.match(transfer,/mesh.userData.placementGround=true;return mesh/);assert.match(scene,/mesh\(vertices,uv,indices,roadMaterial,'Native surveyed road ribbon'\)/);assert.match(scene,/mesh\(shoulder,suv,si,shoulderMaterial,'Native surveyed shoulder ribbon'\)/);
});
// Actual native paint mesh: the production-wide merged road marking surface has
// broad bounds even when most of its triangles are many kilometres away. Its
// physical triangle results must remain identical (including DoubleSide).
test('native whole-network road markings: exact probe acceleration, repeated coordinates and opposite ordering preserve every hit',()=>{
 const roadGrid=new Map(),cell=32,key=(x,z)=>Math.floor(x/cell)+','+Math.floor(z/cell),clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
 for(const e of data.edges){e.stations=e.elevationProfile.map(p=>p[0]);for(let i=1;i<e.points.length;i++){const a=e.points[i-1],b=e.points[i],seg={a,b,edgeId:e.id};for(let x=Math.floor((Math.min(a[0],b[0])-42)/cell);x<=Math.floor((Math.max(a[0],b[0])+42)/cell);x++)for(let z=Math.floor((Math.min(a[1],b[1])-42)/cell);z<=Math.floor((Math.max(a[1],b[1])+42)/cell);z++){const k=x+','+z;if(!roadGrid.has(k))roadGrid.set(k,[]);roadGrid.get(k).push(seg);}}}
 function otherRoadDistance(x,z,id){let best=Infinity;for(const {a,b,edgeId} of roadGrid.get(key(x,z))||[]){if(edgeId===id)continue;const dx=b[0]-a[0],dz=b[1]-a[1],t=clamp(((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz||1),0,1);best=Math.min(best,(x-a[0]-t*dx)**2+(z-a[1]-t*dz)**2);}return Math.sqrt(best);}
 const positions=[],indices=[];
 const at=(e,d)=>{const p=pointAt(e,d),a=pointAt(e,Math.max(0,d-3)),b=pointAt(e,Math.min(e.lengthMeters,d+3)),dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz)||1;return {x:p[0],z:p[1],nx:-dz/l,nz:dx/l,y:profileHeight(e.elevationProfile,d)};};
 for(const edge of data.edges){const length=edge.lengthMeters;function mark(from,to,offset,width){const count=Math.max(1,Math.ceil((to-from)/2)),first=positions.length/3;let clearBefore=false;for(let j=0;j<=count;j++){const p=at(edge,from+(to-from)*j/count);for(const d of [offset-width/2,offset+width/2])positions.push(p.x+p.nx*d,p.y+.253,p.z+p.nz*d);const clear=otherRoadDistance(p.x+p.nx*offset,p.z+p.nz*offset,edge.id)>4.4;if(j&&clear&&clearBefore){const k=first+j*2;indices.push(k-2,k-1,k,k-1,k+1,k);}clearBefore=clear;}}
 for(let d=12;d+3<length-12;d+=12)mark(d,d+3,0,.105);if(length>100)for(const side of [-1,1])mark(12,length-12,side*2.83,.085);}
 const scene=new THREE.Scene(),g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));g.setIndex(indices);const material=new THREE.MeshStandardMaterial({side:THREE.DoubleSide}),mesh=new THREE.Mesh(g,material);mesh.name='Native surveyed road markings';scene.add(mesh);
 const edge=data.edges.find(e=>e.id==='albula-road-5'),samples=[];for(let d=40;d<1500;d+=40){const p=at(edge,d);for(const lane of [-2.83,0,2.83,5.6]){const x=p.x+p.nx*lane,z=p.z+p.nz*lane;samples.push({x,z,lo:p.y+.15,hi:p.y+.4,radius:22});samples.push({x,z,lo:p.y+3.9,hi:p.y+6.6,radius:22});}}
 const queries=[...samples,...samples,...samples.slice(0,40).reverse()];
 const measure=accelerate=>{const t=performance.now(),probe=createScenePlacementProbe(THREE,scene,{areas:samples,accelerate,profile:true}),hits=queries.map(q=>probe(q.x,q.z,q.lo,q.hi));return {hits,elapsed:performance.now()-t,stats:probe.stats()};};
 const baseline=measure(false),fast=measure(true);assert.deepEqual(fast.hits,baseline.hits);assert(baseline.hits.some(Boolean)&&baseline.hits.some(h=>!h));assert.equal(fast.stats.acceleratedMeshes,1);assert(fast.stats.memoHits>=samples.length);assert(fast.stats.acceleratedQueries>0);assert(fast.stats.largeMeshes[0].fastTests>0);assert.equal(fast.stats.largeMeshes[0].triangles,indices.length/3);
 const reverse=createScenePlacementProbe(THREE,scene,{areas:samples,profile:true});assert.deepEqual([...queries].reverse().map(q=>reverse(q.x,q.z,q.lo,q.hi)),[...baseline.hits].reverse());
 // Context-dependent exclusion must still be evaluated, even at the same
 // exact coordinates as another probe: no mutable/ignore object enters memo.
 const q=samples.find((q,i)=>!baseline.hits[i]);const box=new THREE.Mesh(new THREE.BoxGeometry(1,1,1),material);box.position.set(q.x,(q.hi+q.lo)/2,q.z);box.userData.placementFurniture=true;scene.add(box);
 const furniture=createScenePlacementProbe(THREE,scene,{areas:[q]});assert.equal(furniture(q.x,q.z,q.lo,q.hi),true);assert.equal(furniture(q.x,q.z,q.lo,q.hi,{table:true,x:q.x,z:q.z}),false);assert.equal(furniture(q.x,q.z,q.lo,q.hi),true);
 console.log('Native full-paint source witness',JSON.stringify({triangles:indices.length/3,queries:queries.length,positive:baseline.hits.filter(Boolean).length,baseline:{ms:baseline.elapsed,stats:baseline.stats},optimized:{ms:fast.elapsed,stats:fast.stats}}));
 g.dispose();box.geometry.dispose();material.dispose();
});
