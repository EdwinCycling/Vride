import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash,webcrypto} from 'node:crypto';
import * as T from '../assets/vendor/three/0.160.0/build/three.module.js';
import {cropStrade2021,utm32} from '../assets/strade-bianche-2021.mjs';
import {loadStradeReviewBundle} from '../assets/strade-bianche-review-bundle.mjs';
import {createStradeReviewScene,createStradeRoadDistance,buildStradeRoadChunk} from '../assets/strade-bianche-review-scene.mjs';
import {createWorldRoadLayout} from '../assets/ride-surface.js';
import {readStradeModelSites,planStradeModelSite,validateStradeGlb,createStradeModelStream} from '../assets/strade-bianche-model-sites.mjs';
import {ObjectIndex} from '../assets/landscape-objects/placement-engine.mjs';
import {installWorldRoadDressing} from '../assets/world-road-materials.js';
import {createStradeLandCover} from '../assets/strade-bianche-landscape.mjs';
import {readStradePlantParcels,createStradePlantStream} from '../assets/strade-bianche-plants.mjs';
import {stradeNativeParts,nativeStradeSpec} from '../assets/strade-bianche-native-models.mjs';

// Synthetic test data only. This is not a surveyed race route or LiDAR.
function fixture(){
  const R=6371008.8,delta=100002/R*180/Math.PI;
  const points=Array.from({length:1001},(_,i)=>({lat:43.3186-delta*(1-i/1000),lon:11.3316}));
  const route=cropStrade2021({points,source:{edition:2021,scope:'last-100',
    url:'synthetic test',license:'test only',attribution:'test fixture'}});
  const encode=x=>Buffer.from(JSON.stringify(x));
  const hash=b=>createHash('sha256').update(b).digest('hex');
  const [e,n]=utm32({lat:43.3186,lon:11.3316});
  const routeBytes=encode(route),profileBytes=encode({heights:route.points.map(()=>100)});
  const source={url:'synthetic test',license:'test only',attribution:'test fixture',
    verticalDatum:'test datum',acquired:'test',resolutionM:8};
  const manifest={schema:'vride.strade-lidar.v1',crs:'EPSG:32632',cellM:8,tileCells:16,
    origin:{easting:e,northing:n},verticalDatum:'test datum',sources:{dtm:source,dsm:source},
    coverage:{complete:true},routeSha256:hash(routeBytes),
    profile:{file:'profile.json',sha256:hash(profileBytes),count:route.points.length},tiles:[]};
  const files=new Map([['test/last100.json',routeBytes],['test/tiles/profile.json',profileBytes],
    ['test/surface-intervals.json',encode([{from:0,to:route.lengthM,kind:'limestone-gravel',widthM:7}])]]);
  // The starting tile is at the projected first point, not at the finish.
  const [east,north]=utm32(route.points[0]),tx=Math.floor(east/128),ty=Math.floor(north/128);
  for(let x=tx-4;x<=tx+4;x++)for(let y=ty-4;y<=ty+4;y++){
    const data=Buffer.alloc(16*16*8);
    for(let i=0;i<16*16*2;i++)data.writeFloatLE(100,i*4);
    const file=x+'_'+y+'.f32';manifest.tiles.push({x,y,file,sha256:hash(data)});
    files.set('test/tiles/'+file,data);
  }
  files.set('test/tiles/manifest.json',encode(manifest));
  const asFiles=()=>[...files].map(([path,data])=>({name:path.split('/').at(-1),webkitRelativePath:path,
    arrayBuffer:async()=>Uint8Array.from(data).buffer}));
  return {files,asFiles,manifest,route};
}

test('local bundle verifies route, profile and coordinate origin before creating the runtime',async()=>{
  const f=fixture(),options={subtle:webcrypto.subtle};
  const b=await loadStradeReviewBundle(f.asFiles(),options);
  assert.equal(b.runtime.status,'HOLD');assert.equal(b.land,null);
  assert.equal(b.runtime.graph.segments[0].roadWidthMeters,7);
  f.files.set('test/last100.json',Buffer.from('{}'));
  await assert.rejects(loadStradeReviewBundle(f.asFiles(),options),/Routecontrolesom/);
  const g=fixture();g.files.set('test/tiles/profile.json',Buffer.from('{}'));
  await assert.rejects(loadStradeReviewBundle(g.asFiles(),options),/Profielcontrolesom/);
});

test('local scene streams real-format tiles and shared road geometry, then releases them',async()=>{
  const f=fixture(),b=await loadStradeReviewBundle(f.asFiles(),{subtle:webcrypto.subtle});
  const scene=new T.Scene(),owner=createStradeReviewScene(T,scene,b);
  const p=owner.frameAt(50);
  assert.ok(p&&Number.isFinite(p.y)&&Math.abs(p.y-100.12)<.02);
  assert.equal(await owner.refresh(p.x,p.z),true);
  const stats=owner.stats();assert.ok(stats.tiles>0&&stats.roadChunks>0&&stats.lidar.loaded>0);
  assert.equal(await owner.refresh(p.x,p.z),false);
  assert.ok(owner.update({distance:50,dt:.1,speed:8,rain:0,wetness:0}));
  assert.ok(owner.update({distance:b.review.lengthM,dt:.1,speed:0,rain:1,wetness:1}));
  owner.dispose();owner.dispose();assert.equal(scene.children.length,0);
});

test('road chunk uses the same upward triangles and measured width as the shared ribbon',async()=>{
  const f=fixture(),b=await loadStradeReviewBundle(f.asFiles(),{subtle:webcrypto.subtle});
  const segment=b.runtime.graph.segments[0],layout=createWorldRoadLayout(segment,()=>100);
  const mat=new T.MeshStandardMaterial(),chunk=buildStradeRoadChunk(T,layout,layout.chunks[0],mat);
  const g=chunk.mesh.geometry;
  assert.equal(g.attributes.aRoadDressing.count,g.attributes.position.count);
  assert.ok(g.attributes.normal.getY(0)>.95);
  const distance=createStradeRoadDistance([segment]),p=b.runtime.sampleAt(50);
  assert.ok(distance(p.x,p.z)<.1);assert.ok(Number.isNaN(distance(p.x+1000,p.z)));
  chunk.dispose();mat.dispose();
});

test('road shader declarations end before Three preprocessor directives',()=>{
  const mat=new T.MeshStandardMaterial();
  installWorldRoadDressing(T,mat,{finish:3});
  const shader={uniforms:{},vertexShader:'#define STANDARD\n#include <begin_vertex>',
    fragmentShader:'#include <color_fragment>'};
  mat.onBeforeCompile(shader,{});
  assert.match(shader.vertexShader,/vRoadWorld;\s*\n#define STANDARD/);
  mat.dispose();
});

function glb(json){
  const raw=Buffer.from(JSON.stringify(json)),size=Math.ceil(raw.length/4)*4,b=Buffer.alloc(20+size,0x20);
  b.writeUInt32LE(0x46546c67,0);b.writeUInt32LE(2,4);b.writeUInt32LE(b.length,8);
  b.writeUInt32LE(size,12);b.writeUInt32LE(0x4e4f534a,16);raw.copy(b,20);
  return Uint8Array.from(b).buffer;
}
test('surveyed model sites reserve only clear ground and accept local embedded GLB',async()=>{
  const source={url:'test',license:'test only',attribution:'test'};
  const input={id:'test-building',reviewed:true,file:'models/house.glb',modelSource:source,footprintSource:source,
    anchor:{lat:43.3186,lon:11.3316},yaw:0,heightM:5,baseOffsetM:0,
    footprint:[[11.3313,43.3183],[11.3319,43.3183],[11.3319,43.3189],[11.3313,43.3189]],
    parts:[{x:0,z:0,widthM:4,depthM:4}]};
  const [site]=readStradeModelSites([input]),env={ground:()=>100,roadClearance:()=>3,index:new ObjectIndex()};
  assert.throws(()=>readStradeModelSites([{...input,file:'../house.glb'}]));
  assert.equal(planStradeModelSite(site,{...env,roadClearance:()=>.5}).ok,false);
  const planned=planStradeModelSite(site,env);assert.equal(planned.ok,true);assert.equal(planned.site.y,100);
  assert.equal(planStradeModelSite(site,env).reason,'reserved');
  const exact={...site,x:0,z:0,yaw:0,footprintId:'mapped-house',
    ring:[[-2,-2],[2,-2],[2,2],[-2,2]]};
  const fresh=()=>({...env,index:new ObjectIndex()});
  assert.equal(planStradeModelSite(exact,{...fresh(),land:{at:()=>({id:'mapped-house',kind:'building'})}}).ok,true);
  assert.equal(planStradeModelSite(exact,{...fresh(),land:{at:()=>({id:'other',kind:'building'})}}).reason,'mapped obstacle');
  assert.equal(planStradeModelSite(exact,{...fresh(),land:{at:()=>({id:'pond',kind:'water'})}}).reason,'mapped obstacle');
  assert.equal(planStradeModelSite({...exact,parts:[{...exact.parts[0],yaw:Math.PI/4}]},fresh()).reason,'outside footprint');
  assert.throws(()=>validateStradeGlb(glb({images:[{uri:'https://example.test/a.png'}]})),/externe/);
  const scene=new T.Scene(),stream=createStradeModelStream(T,scene,async()=>glb({asset:{version:'2.0'}}),async()=>{
    const root=new T.Group(),mesh=new T.Mesh(new T.BoxGeometry(4,4,4),new T.MeshStandardMaterial());
    mesh.position.y=2;root.add(mesh);return {scene:root};
  });
  stream.update([planned.site],{x:0,z:0});await new Promise(r=>setImmediate(r));
  assert.equal(stream.stats().ready,1);assert.equal(scene.children.length,1);
  stream.update([],{x:1000,z:1000});assert.equal(scene.children.length,0);stream.dispose();
});

test('plant footprints exclude mapped holes and buildings, including between probes',()=>{
  const source={url:'test',license:'test only',attribution:'test'};
  const land=createStradeLandCover({type:'FeatureCollection',features:[
    {id:'orchard',properties:{landuse:'orchard'},geometry:{type:'Polygon',coordinates:[
      [[11.329,43.316],[11.334,43.316],[11.334,43.321],[11.329,43.321],[11.329,43.316]],
      [[11.33155,43.31855],[11.33165,43.31855],[11.33165,43.31865],[11.33155,43.31865],[11.33155,43.31855]]
    ]}},
    {id:'building',properties:{building:'yes'},geometry:{type:'Polygon',coordinates:[
      [[11.332,43.3185],[11.3321,43.3185],[11.3321,43.3186],[11.332,43.3186],[11.332,43.3185]]
    ]}}
  ]},source);
  const box=(x,z,width=2,depth=2)=>({x,z,width,depth,yaw:.3});
  assert.equal(land.containsBox('orchard','orchard',box(0,0)),false);
  assert.equal(land.containsBox('orchard','orchard',box(20,0)),true);
  assert.equal(land.containsBox('orchard','orchard',box(0,0,30,30)),false);
  assert.equal(land.containsBox('orchard','orchard',box(43,6,25,25)),false);
});

test('plant stream instances shared near/far kit geometry and releases it',async()=>{
  const source={url:'test',license:'test only',attribution:'test'};
  const p={id:'p',landId:'orchard',reviewed:true,kind:'olive',season:'dormant',
    center:{lat:43.3186,lon:11.3316},yaw:0,rows:2,bays:3,spacing:6,source};
  assert.equal(readStradePlantParcels([p]).length,1);
  assert.throws(()=>readStradePlantParcels([{...p,rows:1000}]));
  const scene=new T.Scene();let released=false;
  const stream=createStradePlantStream(T,scene,async()=>({createStradeKit:()=>{
    const geometry=new T.BoxGeometry(1,1,1),material=new T.MeshStandardMaterial();
    return {make(){const g=new T.Group();g.add(new T.Mesh(geometry,material));return g;},
      dispose(){released=true;geometry.dispose();material.dispose();}};
  }}));
  assert.equal(await stream.prepare(),true);
  stream.update([{id:'a',kind:'olive',season:'dormant',x:10,y:100,z:0,yaw:0},
    {id:'b',kind:'olive',season:'dormant',x:12,y:100,z:0,yaw:1}],{x:0,z:0});
  assert.ok(scene.children.every(m=>m.isInstancedMesh));assert.equal(stream.stats().batches,2);
  stream.dispose();assert.equal(scene.children.length,0);assert.equal(released,true);
});

test('native gate leaves the road open and native models release their kit',async()=>{
  const source={url:'test',license:'test only',attribution:'test',date:'test',verified:true};
  const spec={kind:'porta',width:14,opening:6,depth:3,rise:1.55,spring:3.9};
  assert.deepEqual(stradeNativeParts(spec).map(p=>p.x),[-5,5]);
  const [site]=readStradeModelSites([{id:'gate',reviewed:true,spec,stationM:50,footprintId:'gate-map',
    corridor:{verified:true,left:-2,right:2,top:3,depth:4},modelSource:source,footprintSource:source,
    anchor:{lat:43.3186,lon:11.3316},yaw:0,heightM:9,baseOffsetM:0,
    footprint:[[11.3313,43.3183],[11.3319,43.3183],[11.3319,43.3189],[11.3313,43.3189]]}]);
  assert.equal(nativeStradeSpec({...site,y:100},()=>100).grade(1),0);
  const scene=new T.Scene();let released=0;
  const stream=createStradeModelStream(T,scene,null,null,{ground:()=>100,loadKit:async()=>({createStradeKit:()=>{
    const g=new T.BoxGeometry(2,2,2),m=new T.MeshStandardMaterial();
    return {make(){const root=new T.Group(),mesh=new T.Mesh(g,m);mesh.position.y=1;root.add(mesh);return root;},
      dispose(){released++;g.dispose();m.dispose();}};
  }})});
  const placed={...site,y:100,localParts:site.parts};
  stream.update([placed],{x:0,z:0});await new Promise(r=>setImmediate(r));
  assert.equal(stream.stats().ready,1);stream.update([],{x:1000,z:0});assert.equal(released,1);
  stream.dispose();
});
