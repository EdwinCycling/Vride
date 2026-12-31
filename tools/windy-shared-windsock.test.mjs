import {test} from 'node:test';
import assert from 'node:assert/strict';
import {WORLD_MAP_GRAPH} from '../assets/world-map-graph.js';
import {buildWorldRouteGeometry} from '../assets/world-route-geometry.js';
import {createElevationProfileSampler} from '../assets/world-route-runtime.js';
import {makeRoadSamples,makeRoadIndex} from '../assets/world-roadbed.js';
import {createPolylineSampler} from '../assets/world-scenery.js';
import {sourceSampler} from '../assets/landscape-objects/placement-context.mjs';
import {createRouteLife} from '../assets/landscape-objects/route-life.mjs';
import {windMarkerPose} from '../assets/world-windy.js';
import {measureWindySock,mountWindySock} from '../assets/windy-shared-windsock.mjs';
import * as T from '../assets/vendor/three/0.160.0/build/three.module.js';
const graph=buildWorldRouteGeometry(WORLD_MAP_GRAPH),segment=graph.segments.find(e=>e.id==='windy-canyon'),polyline=createPolylineSampler(segment.mapPoints),profiles=new Map(),samples=makeRoadSamples(graph.segments,(p,m)=>{if(!profiles.has(p))profiles.set(p,createElevationProfileSampler(p));return profiles.get(p)(m)}),index=makeRoadIndex(samples),sourceAt=sourceSampler(samples);
const r=.32,[sx,sz]=polyline(r),[ax,az]=polyline(r-.002),[bx,bz]=polyline(r+.002),len=Math.hypot(bx-ax,bz-az),tx=(bx-ax)/len,tz=(bz-az)/len;
const marker={segmentId:segment.id,m:3200,x:sx+tz*8,z:sz-tx*8,canyon:true,tx,tz,length:segment.lengthMeters};
// Actual physical graph and all road footprints; the flat ground here is ONLY
// a unit fixture for rejection behaviour, not native terrain proof.
const ground=()=>sourceAt('windy-canyon',3200).y,fixture={marker,ground,nearest:index.nearest,sourceAt,water:()=>false,obstacleAt:()=>false};
test('canonical source marker has actual route clearance in both directions and keeps its exact existing physical position',()=>{
 const p=measureWindySock(fixture);assert.ok(p.ok,p.reason);assert.ok(p.minClearance>1.3);assert.ok(p.probeCount>100);
 assert.equal(marker.x,-6980.9725587116445);assert.equal(marker.z,-399.3704282515642);
 const a=windMarkerPose(marker,1),b=windMarkerPose(marker,-1);
 assert.ok(a.downX*tx+a.downZ*tz<-.96);assert.ok(b.downX*tx+b.downZ*tz>.96);assert.ok(a.speed&&b.speed);
});
test('missing terrain, wet ground, different source, relief and blocked sweep/sight reject instead of replacing existing marker',()=>{
 for(const a of [{marker:{...marker,m:1200}},{marker:{...marker,segmentId:'coast-east'}},{ground:()=>NaN},{water:()=>true},{nearest:()=>({d:4})},{ground:(x,z)=>ground()+x-marker.x},{obstacleAt:()=>true}])assert.equal(measureWindySock({...fixture,...a}).ok,false);
});
test('shared kit two real assembled draws fit the measured sweep and use existing wind pose',()=>{
 const kit=createRouteLife(T),model=kit.make('windsock',0);assert.equal(model.children.length,2);
 for(const yaw of [-3,-1,0,1,3])for(const strength of [0,.5,1]){
  model.rotation.y=yaw;model.userData.update(0,strength,0);model.updateMatrixWorld(true);
  for(const mesh of model.children){const p=mesh.geometry.attributes.position;
   for(let i=0;i<p.count;i++){
    const v=new T.Vector3().fromBufferAttribute(p,i).applyMatrix4(mesh.matrixWorld);
    assert.ok(Math.hypot(v.x,v.z)<2.1);assert.ok(v.y>=-.00001&&v.y<3.95);
   }
  }
 }
 kit.dispose();
});
test('only one static owner is mounted, actual runtime-pose adapter uses wind direction; disposal removes owner',()=>{
 const scene=new T.Scene(),mounted=mountWindySock({T,scene,marker,samples,ground,nearest:index.nearest,water:()=>false});assert.ok(mounted.ok,mounted.reason);
 assert.equal(scene.children.length,1);const p=windMarkerPose(marker,-1);mounted.update(1,p);assert.equal(mounted.root.rotation.y,p.yaw);assert.equal(mounted.root.userData.objectId,'windy-canyon:windsock:3200');mounted.dispose();assert.equal(scene.children.length,0);
});

test('actual Three scene obstacle rejects central mount and leaves prior owners intact',()=>{
 const scene=new T.Scene(),obstacle=new T.Mesh(new T.BoxGeometry(.8,2,.8),new T.MeshStandardMaterial());obstacle.position.set(marker.x,ground()+1,marker.z);scene.add(obstacle);
 const mounted=mountWindySock({T,scene,marker,samples,ground,nearest:index.nearest,water:()=>false});assert.equal(mounted.ok,false);assert.equal(scene.children.length,1);assert.equal(scene.children[0],obstacle);
});
