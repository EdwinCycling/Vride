import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../assets/vendor/three/0.160.0/build/three.module.js';
import {planVillageEntrySigns,mountVillageEntrySigns} from '../assets/village-entry-signs.mjs';
import {HERRIOT_EDGES,HERRIOT_NODES} from '../assets/james-herriot-world.mjs';
import {buildWorldRouteGeometry} from '../assets/world-route-geometry.js';
import {herriotRelief,shapeHerriotRoadHeight} from '../assets/james-herriot-terrain.mjs';
import {shapeHerriotPadHeight,herriotPadClearance} from '../assets/james-herriot-pads.mjs';
import {makeRoadSamples,makeRoadIndex} from '../assets/world-roadbed.js';
import {createWorldRoadLayout,createWorldRideSurface} from '../assets/ride-surface.js';
import {planHabitatStations} from '../assets/landscape-habitats.js';
import {WORLD_MAP_GRAPH} from '../assets/world-map-graph.js';
import {planSettlementKit} from '../assets/ride-settlement-kit.js';

function elevation(p,m) {
  if(!p?.length)return 0;
  const i=p.findIndex(v=>v[0]>=m);
  if(i<=0)return p[Math.max(0,i<0?p.length-1:i)][1];
  const [a,x]=p[i-1],[b,y]=p[i];
  return x+(y-x)*(m-a)/(b-a);
}

test('authored Yorkshire villages get safe, correctly directed signs on the actual road surface',()=>{
  const edges=buildWorldRouteGeometry({
    nodes:[...HERRIOT_NODES,{id:'hill-gate',x:500,y:250}],
    segments:HERRIOT_EDGES.filter(e=>e.id!=='herriot-access'),junctions:[],startSegments:{}
  }).segments;
  const samples=makeRoadSamples(edges,elevation),near=makeRoadIndex(samples).nearest;
  const surface=createWorldRideSurface(new Map(edges.map(e=>[e.id,createWorldRoadLayout(e,elevation)])));
  const ground=(x,z)=>shapeHerriotPadHeight(x,z,shapeHerriotRoadHeight(x,z,herriotRelief(x,z),near,samples));
  const occupied=planHabitatStations({segments:edges,nearRoad:near,groundHeight:ground,maxCount:4000})
    .filter(p=>!herriotPadClearance(p.x,p.z,p.radius));
  const result=planVillageEntrySigns({
    segments:edges,samples,near,ground,occupied,
    surfaceAt:(e,s,l)=>surface.sample({id:e.id,ratio:s/e.lengthMeters,direction:1},l,{})
  });
  for(const name of ['Darrowby','Reeth','Askrigg']){
    const signs=result.signs.filter(s=>s.name===name);
    assert.ok(signs.some(s=>s.direction===1),name+' forward entry');
    assert.ok(signs.some(s=>s.direction===-1),name+' reverse entry');
    assert.ok(signs.every(s=>s.style==='england'));
  }
  for(const sign of result.signs){
    const edge=edges.find(e=>e.id===sign.edgeId);
    const road=surface.sample({id:edge.id,ratio:sign.station/edge.lengthMeters,direction:1},0,{});
    assert.ok(Math.hypot(sign.x-road.x,sign.z-road.z)<.001);
    assert.ok(sign.beamY-road.y>=5.35);
    for(const post of sign.posts)assert.ok(near(post.x,post.z,38).d>=sign.half+.65);
  }
});

test('real regional settlement plans receive Italian, Alpine, Dutch and Flemish signs',()=>{
  const ids=new Set(['pienza-route','alpine-valley-native-a-b','coast-west','flanders-net-link-0','tuesday-flanders-route']);
  const edges=buildWorldRouteGeometry({...WORLD_MAP_GRAPH,
    segments:WORLD_MAP_GRAPH.segments.filter(e=>ids.has(e.id)),junctions:[]}).segments;
  const samples=makeRoadSamples(edges,elevation),near=makeRoadIndex(samples).nearest;
  // Flat verge approximation for this placement integration test.
  const ground=(x,z)=>near(x,z,500)?.y??0;
  const settlements=planSettlementKit({segments:edges,samples,ground,near,isWater:()=>false});
  const surface=createWorldRideSurface(new Map(edges.map(e=>[e.id,createWorldRoadLayout(e,elevation)])));
  const {signs}=planVillageEntrySigns({segments:edges,samples,settlements,ground,near,
    surfaceAt:(e,s,l)=>surface.sample({id:e.id,ratio:s/e.lengthMeters,direction:1},l,{})});
  assert.deepEqual(new Set(signs.map(s=>s.style)),new Set(['italy','alpine','dutch','flanders']));
  assert.equal(signs.filter(s=>s.name==='Pienza').length,2);
  assert.equal(signs.filter(s=>s.name==='Kwaremont').length,2);
});

function regionalFixture() {
  const segments=[
    ['pienza-route','italy'],['alpine-test','alpine'],['coast-west','lowlands'],['flanders-test','lowlands'],['farm','italy']
  ].map(([id,style],i)=>({id,style,x:i*500,lengthMeters:1000,roadWidthMeters:7}));
  const settlements=segments.map(e=>({
    id:e.id,style:e.style,fraction:e.id==='pienza-route' ? .76 : .5,
    type:e.id==='farm'?'farm':'village',station:500,
    objects:[-20,0,20].map(along=>({along,x:e.x+15,z:500+along,w:8,d:7,radius:5.4}))
  }));
  const surfaceAt=(e,s,lane)=>({x:e.x+lane,y:.01*s,z:s,tx:0,tz:1});
  const near=x=>({d:Math.min(...segments.map(e=>Math.abs(x-e.x)))});
  const ground=(x,z)=>.01*z+x*.0001;
  return {segments,settlements,surfaceAt,near,ground};
}

test('regional styles and names follow built villages, with no gates at farms',()=>{
  const fixture=regionalFixture(),result=planVillageEntrySigns(fixture);
  assert.equal(result.signs.length,8);
  assert.equal(result.signs.filter(s=>s.name==='Pienza').length,2);
  assert.deepEqual(new Set(result.signs.map(s=>s.style)),new Set(['italy','alpine','dutch','flanders']));
  assert.ok(result.signs.every(s=>s.edgeId!=='farm'&&s.beamY>=.01*s.station+5.36));
  assert.deepEqual(planVillageEntrySigns(fixture).signs,result.signs);
});

test('water, unsafe ground, roads and occupied supports prevent placement',()=>{
  const fixture=regionalFixture();
  for(const override of [
    {isWater:()=>true},
    {ground:(x,z)=>x*10+z*10},
    {near:()=>({d:1})},
    {occupied:fixture.segments.map(e=>({x:e.x,z:500,width:100,depth:900,yaw:0}))}
  ]){
    const result=planVillageEntrySigns({...fixture,...override});
    assert.equal(result.signs.length,0);
    assert.ok(result.skipped.length>0);
  }
});

test('reverse-facing structures use the ground height of the correct post',()=>{
  const sign=planVillageEntrySigns(regionalFixture()).signs.find(s=>s.direction===-1);
  const scene=new T.Scene(),written=[];
  const canvas2d=()=>[{},{
    fillRect(){},strokeRect(){},beginPath(){},moveTo(){},lineTo(){},closePath(){},arc(){},fill(){},
    measureText:t=>({width:t.length*40}),
    fillText:t=>written.push(t)
  }];
  const layer=mountVillageEntrySigns(T,scene,[sign],canvas2d);
  assert.deepEqual(written,[sign.name]);
  const structure=layer.root.children.find(o=>o.isInstancedMesh);
  const m=new T.Matrix4(),p=new T.Vector3(),q=new T.Quaternion(),scale=new T.Vector3();
  structure.getMatrixAt(0,m);m.decompose(p,q,scale);
  const post=sign.posts[1];
  assert.ok(Math.hypot(p.x-post.x,p.z-post.z)<.001);
  assert.ok(Math.abs((p.y-scale.y/2)-post.bottom)<.001);
  const face=layer.root.children.find(o=>o.isMesh&&!o.isInstancedMesh);
  const normal=new T.Vector3(0,0,1).applyQuaternion(face.quaternion);
  assert.ok(normal.z>.99,'the name faces approaching reverse-direction riders');
  layer.dispose();
  assert.equal(scene.children.length,0);
});

test('all regional boards render and roadside boards follow the local traffic side',()=>{
  const base=planVillageEntrySigns(regionalFixture()).signs;
  const signs=[...base,{...base[0],style:'england',name:'Darrowby'}];
  const scene=new T.Scene(),written=[];
  const canvas2d=()=>[{}, {
    fillRect(){},strokeRect(){},beginPath(){},moveTo(){},lineTo(){},closePath(){},arc(){},fill(){},
    measureText:t=>({width:t.length*40}),fillText:t=>written.push(t)
  }];
  const layer=mountVillageEntrySigns(T,scene,signs,canvas2d);
  const faces=layer.root.children.filter(o=>o.isMesh&&!o.isInstancedMesh);
  assert.equal(faces.length,signs.length*2);
  assert.equal(written.length,new Set(signs.map(s=>s.style+':'+s.name)).size);
  signs.forEach((s,i)=>{
    const right=new T.Vector3(1,0,0).applyQuaternion(faces[2*i].quaternion);
    const offset=faces[2*i+1].position.clone().sub(faces[2*i].position).dot(right);
    assert.ok(s.style==='england'?offset<0:offset>0,s.style+' traffic-side board');
  });
  layer.dispose();
});
