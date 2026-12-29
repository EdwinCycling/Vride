import test from 'node:test';import assert from 'node:assert/strict';
import * as THREE from '../assets/vendor/three/0.160.0/build/three.module.js';
import {createReef,reefBoreWaterOutside} from '../assets/reef-scene.mjs';import {WORLD_MAP_GRAPH} from '../assets/world-map-graph.js';import {buildWorldRouteGeometry} from '../assets/world-route-geometry.js';import {createElevationProfileSampler} from '../assets/world-route-runtime.js';import {createWorldRoadLayout,createWorldRideSurface} from '../assets/ride-surface.js';
const T={...THREE,TextureLoader:class{load(){return new THREE.Texture();}}};
test('dry bore excludes only sea surface fragments inside actual glass and flared portal ellipse',()=>{
 for(const s of [850,870,890,3100,9060,9080,9100]){assert.equal(reefBoreWaterOutside(s,0,0),0);assert.equal(reefBoreWaterOutside(s,12,0),1);assert.equal(reefBoreWaterOutside(s,0,9),1);assert.equal(reefBoreWaterOutside(s,3,1),0);}
 for(const s of [830,9120]){assert.equal(reefBoreWaterOutside(s,8,0),0);assert.equal(reefBoreWaterOutside(s,0,-6),1);assert.equal(reefBoreWaterOutside(s,9,0),1);}
 for(const s of [810,829.99,9120.01,9140])assert.equal(reefBoreWaterOutside(s,0,0),1);
 assert.equal(reefBoreWaterOutside(1000,6.35,0),.5);
});
test('actual water-plane viewport rays hit inside the physical tunnel aperture in both directions',()=>{
 const id='coral-passage',seg=buildWorldRouteGeometry(WORLD_MAP_GRAPH).segments.find(s=>s.id===id),h=createElevationProfileSampler(seg.elevationProfile),surface=createWorldRideSurface(new Map([[id,createWorldRoadLayout(seg,(_,d)=>h(d))]])),sample=s=>surface.sample({id,ratio:s/10000,direction:1},0,{}),group=new T.Group(),reef=createReef(T,group,sample),root=group.children[0],sea=root.getObjectByName('Sea surface'),cam=new T.PerspectiveCamera(69,1289/853,.05,9000),ray=new T.Raycaster();assert(sea.material.fragmentShader.includes('boreOutside'));assert(sea.geometry.attributes.aRoadY);
 for(const [s,direction] of [[870,1],[890,1],[9060,1],[9079,-1],[890,-1]]){reef.update(s,0,85);group.updateMatrixWorld(true);sea.geometry.computeBoundingSphere();const a=sample(s),b=sample(s+direction*18);cam.position.set(a.x,a.y+1.62,a.z);cam.lookAt(b.x,b.y+.3,b.z);cam.updateMatrixWorld(true);let count=0;for(const yy of [.45,.5,.55,.6,.7,.8,.9])for(const xx of [.42,.5,.58]){ray.setFromCamera(new T.Vector2(xx*2-1,1-yy*2),cam);const hit=ray.intersectObject(sea,false)[0];if(!hit)continue;const uv=hit.uv,station=Math.max(740,Math.min(9210,Math.floor(s/12)*12-153+uv.x*450)),off=(uv.y*2-1)*140,road=sample(station).y;const outside=reefBoreWaterOutside(station,off,hit.point.y-road-2.85);if(outside<.01)count++;}assert(count>0,`${s}/${direction} no water-plane bore ray`);
 }
});
