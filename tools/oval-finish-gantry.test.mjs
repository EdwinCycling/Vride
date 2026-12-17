import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as T from '../assets/vendor/three/0.160.0/build/three.module.js';
import {createOvalFinishGantry,ovalFinishLayout} from '../assets/oval-finish-gantry.js';
import {createOneKmTrackVisuals,TRACK_SURFACE_WIDTH_METERS as width} from '../assets/one-km-track-scene.js';
import {createOneKmOvalCurve,createLapTimingState,updateLapTiming} from '../assets/track-lap-engine.js';

const oval=createOneKmOvalCurve(T), close=(a,b,tol=1e-6)=>assert.ok(Math.abs(a-b)<tol,`${a} vs ${b}`);
const make=curve=>createOvalFinishGantry(T,curve,{surfaceWidthMeters:width, makeArtwork:()=>new T.Texture()});
function meshBoxes(group){
  const out=[], im=new T.Matrix4();
  // Calculate the actual geometry extents per mesh/instance, in gantry space.
  group.updateMatrixWorld(true);
  const local=new T.Matrix4().copy(group.matrixWorld).invert();
  group.traverse(o=>{
    if(!o.isMesh)return;
    o.geometry.computeBoundingBox();const root=local.clone().multiply(o.matrixWorld);
    for(let i=0;i<(o.isInstancedMesh?o.count:1);i++){
      const m=root.clone();if(o.isInstancedMesh){o.getMatrixAt(i,im);m.multiply(im);}
      out.push(o.geometry.boundingBox.clone().applyMatrix4(m));
    }
  });return out;
}
function canvasMock(){
  return {createElement:()=>({getContext:()=>new Proxy({}, {get:(_,p)=>p==='createLinearGradient'?()=>({addColorStop(){}}):()=>{}})})};
}

test('one physical canopy is centred on the painted line at the lap wrap, not halfway or on an unrelated ride',()=>{
  const previous=globalThis.document;globalThis.document=canvasMock();
  let visuals;try{visuals=createOneKmTrackVisuals(T,oval);}finally{if(previous===undefined)delete globalThis.document;else globalThis.document=previous;}
  const gates=[];visuals.group.traverse(o=>{if(o.userData.kind==='oval-finish-gantry')gates.push(o);});
  assert.equal(gates.length,1);
  const gate=gates[0], stripe=visuals.group.children.find(o=>o.geometry?.attributes.position.count===4);
  assert.ok(stripe);const p=stripe.geometry.attributes.position,lineA=new T.Vector3().fromBufferAttribute(p,0),lineB=new T.Vector3().fromBufferAttribute(p,1);
  const lineMid=lineA.add(lineB).multiplyScalar(.5);close(lineMid.x,gate.position.x,1e-5);close(lineMid.z,gate.position.z,1e-5);close(lineMid.y-gate.position.y,.04);
  const gatePlane=new T.Plane().setFromNormalAndCoplanarPoint(oval.getTangentAt(0),gate.position);
  const hits=[];let last=gatePlane.distanceToPoint(oval.getPointAt(0));
  for(let m=1;m<=1000;m++){const pt=oval.getPointAt(m/1000),d=gatePlane.distanceToPoint(pt);if(last<0&&d>=0&&pt.distanceTo(gate.position)<1.001)hits.push(m);last=d;}
  assert.deepEqual(hits,[1000]);assert.equal(oval.getLength(),1000);
  const app=fs.readFileSync(new URL('../ride.html',import.meta.url),'utf8');
  assert.match(app,/TRACK_ROUTE\s*\? createOneKmTrackVisuals\(THREE, curve\) : null/);
});

test('plate clearance includes seven lanes, turn curvature, full run-off and the outer rail',()=>{
  const {group}=make(oval),layout=ovalFinishLayout(width),bounds=meshBoxes(group);
  const roadHalf=width/2,expectedRail=roadHalf+2.5;
  const groundParts=bounds.filter(b=>b.min.y<1.1);
  assert.ok(groundParts.length>15);
  let minInside=Infinity;
  for(const b of groundParts){assert.ok(b.max.x<0||b.min.x>0);minInside=Math.min(minInside,Math.min(Math.abs(b.min.x),Math.abs(b.max.x)));}
  assert.ok(minInside>=expectedRail+.60,`${minInside} vs outer rail ${expectedRail}`);
  close(minInside,layout.postOffset-layout.baseHalfWidth,.002);
  // Confirm using the rider's actual curved trajectory, not just a rectangle at station zero.
  for(let at=-3;at<3;at+=.15){const c=oval.getPointAt(at/1000),t=oval.getTangentAt(at/1000),s=new T.Vector3(-t.z,0,t.x);
    for(let k=-3;k<=3;k++){const rider=c.clone().addScaledVector(s,k*1.4);rider.y=1.3;group.worldToLocal(rider);assert.ok(groundParts.every(b=>b.distanceToPoint(rider)>1.4));}}
  const roof=bounds.filter(b=>b.min.x<roadHalf&&b.max.x>-roadHalf);const lower=Math.min(...roof.map(b=>b.min.y));
  assert.ok(lower>4.59&&lower<4.66,`lowest member ${lower}`);
  const pads=bounds.filter(b=>b.min.y<-.25&&b.max.y>-.25);assert.equal(pads.length,2);
});

test('the same stationary assembly follows a relocated track, and lettering faces the approach on either side',()=>{
  const anchor=new T.Vector3(401,2.1,-74),tangent=new T.Vector3(.6,0,-.8), shifted={getPointAt:()=>anchor.clone(),getTangentAt:()=>tangent.clone()};
  const {group}=make(shifted);group.updateMatrixWorld(true);
  assert.ok(group.position.distanceTo(anchor)<1e-9);const towards=group.getObjectByName('Finish approach face'),back=group.getObjectByName('Finish reverse face');
  assert.ok(towards&&back);close(towards.getWorldDirection(new T.Vector3()).dot(tangent),-1);close(back.getWorldDirection(new T.Vector3()).dot(tangent),1);
  for(const [object,expected] of [[towards,-1],[back,1]])assert.equal(Math.sign(object.getWorldPosition(new T.Vector3()).sub(anchor).dot(tangent)),expected);
});

test('detail slider preserves the readable front, roof and supports at 0–100; additions reuse batched geometry',()=>{
  const {group,setDetail}=make(oval);let seen=[];
  for(const detail of [0,15,55,85,100,0]){setDetail(detail);let n=0,front=false,roof=false;group.traverseVisible(o=>{if(!o.isMesh)return;n++;front ||=o.name==='Finish approach face';roof ||=o.name==='Tensioned roof';});assert.ok(front&&roof);seen.push(n);}
  assert.equal(seen[0],seen[1]);assert.equal(seen[1],seen.at(-1));assert.ok(seen[2]>seen[1]&&seen[3]>seen[2]);assert.equal(seen[3],seen[4]);assert.ok(seen[4]<=15,`${seen[4]} draws`);
  assert.match(fs.readFileSync(new URL('../ride.html',import.meta.url),'utf8'),/trackVisuals\?\.setDetail\(detail\)/);
});

test('ordinary 1 km lap timing still records one crossing (paused and reset samples do not add one)',()=>{
  let s=createLapTimingState();const completed=[];for(let distanceMeters=0;distanceMeters<=1008;distanceMeters+=8){const r=updateLapTiming(s,{distanceMeters,elapsedSeconds:distanceMeters/8});s=r.state;completed.push(...r.completed);}
  assert.deepEqual(completed,[{lap:1,seconds:125}]);assert.equal(updateLapTiming(s,{distanceMeters:1008,elapsedSeconds:129,paused:true}).completed.length,0);
});
