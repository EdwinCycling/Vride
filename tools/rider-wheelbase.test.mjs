import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../assets/vendor/three/0.160.0/build/three.module.js';
import {createRiderStudio} from '../assets/rider-studio.js';
import {createRibbonRideSurface,placeBicycleOnRoad,createWorldRideSurface,createWorldRoadLayout} from '../assets/ride-surface.js';
const studio=createRiderStudio(T),kit={id:'a',base:'#fcdd28',accent:'#192531',shorts:'#18202e'},make=()=>studio.create('fit',kit);
const near=(a,b,tol=1e-6)=>assert.ok(Math.abs(a-b)<tol,`${a} vs ${b}`);
test('short race rear centre on the actual mesh; both dropouts follow its hub and the tyre clears the seat tube',()=>{
 const m=make(),rear=m.wheels[0].position,front=m.wheels[1].position;
 near(rear.z,-.455);near(front.z,.635);near(front.z-rear.z,1.090);near(rear.distanceTo(m.crankArm.position),Math.hypot(.410,.075));
 for(const d of [15,55,100]){studio.setDetail(m,d,0);const g=m.mesh.geometry,p=g.attributes.position,parts=g.userData;
 for(const id of parts.chainstayDropouts){const a=new T.Vector3(),v=new T.Vector3();for(let i=0;i<id.sides;i++)a.add(v.fromBufferAttribute(p,id.first+i));a.divideScalar(id.sides);near(a.z,rear.z);near(a.y,rear.y);}
 let min=Infinity;const tube=parts.seatTube;for(let i=0;i<tube.count;i++){const a=tube.start+i;for(const b of [a+1,a+tube.ringSize]){if(b>=tube.start+tube.count)continue;const y=p.getY(a)-rear.y,z=p.getZ(a)-rear.z,dy=p.getY(b)-p.getY(a),dz=p.getZ(b)-p.getZ(a),t=Math.max(0,Math.min(1,-(y*dy+z*dz)/(dy*dy+dz*dz||1)));min=Math.min(min,Math.hypot(y+t*dy,z+t*dz)-.355);}}assert.ok(min>.006,`${d}% clearance ${min}`);}
});
function groundedHubTest(m,out,scale){let i=0;for(const w of m.wheels){m.root.position.set(out.x,out.y,out.z);m.root.rotation.set(-out.pitch,out.yaw,0,'YXZ');m.root.scale.setScalar(scale);m.root.updateMatrixWorld(true);const wp=w.getWorldPosition(new T.Vector3()),side=i++?'front':'rear';near(wp.x,out[side+'X'],.0013);near(wp.z,out[side+'Z'],.0013);near(wp.y-.355*scale,out[side+'Y']+.008,.0013);}}
test('real front and rear tyre contact the same sloped, cambered bend at three scales and in both directions',()=>{
 const row=t=>{const a=t*.95,dx=Math.sin(a),dz=Math.cos(a),x=(1-Math.cos(a))*40,z=Math.sin(a)*40,y=2.1*t*t+4.4*t;return {a:[x+3.1*dz,y+.19,z-3.1*dx],b:[x-3.1*dz,y-.19,z+3.1*dx],aLane:-3.1,bLane:3.1}};
 const runs=[{from:0,to:1,steps:75}],standalone=createRibbonRideSurface(runs,row),m=make();
 const seg={id:'bend',from:'a',to:'b',kind:'road',lengthMeters:38,mapPoints:Array.from({length:25},(_,i)=>{const a=i/24*.95;return [(1-Math.cos(a))*40,Math.sin(a)*40]}),elevationProfile:[[0,0],[38,6.50]]},layout=createWorldRoadLayout(seg,(_p,s)=>6.50*s/38),world=createWorldRideSurface(new Map([['bend',layout]]));
 for(const scale of [.65,1,1.35])for(const direction of [-1,1])for(const ratio of [.1,.43,.77]){const c=standalone.sample(ratio,.84,.30,{});c.tx*=direction;c.tz*=direction;const o=placeBicycleOnRoad(c,(x,z,y)=>standalone.heightAt(ratio,x,z,y),scale,{});assert.ok(o.grounded);groundedHubTest(m,o,scale);const w={};assert.ok(world.fitBicycle({id:'bend',ratio,direction},.84,scale,w));groundedHubTest(m,w,scale);}
});
test('adjacent-road probes and open-route ends retain their separate front/rear reach',async()=>{const {bicycleProbeStations,BICYCLE_FRONT_AXLE_Z:F,BICYCLE_REAR_AXLE_Z:R}=await import('../assets/bicycle-dimensions.js');const [behind,ahead]=bicycleProbeStations(100,2.8);near((100-behind)/(ahead-100),-R/F);near(ahead,102.8);near(behind,100-2.8*.455/.635);});
