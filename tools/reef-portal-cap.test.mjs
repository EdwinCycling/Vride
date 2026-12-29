import test from 'node:test';import assert from 'node:assert/strict';
import * as THREE from '../assets/vendor/three/0.160.0/build/three.module.js';
import {createReef,reefCapCoverage} from '../assets/reef-scene.mjs';import {WORLD_MAP_GRAPH} from '../assets/world-map-graph.js';import {buildWorldRouteGeometry} from '../assets/world-route-geometry.js';import {createElevationProfileSampler} from '../assets/world-route-runtime.js';import {createWorldRoadLayout,createWorldRideSurface} from '../assets/ride-surface.js';
const T={...THREE,TextureLoader:class{load(){return new THREE.Texture();}}};
test('reef closure cannot tint dry sky or land and preserves deep original radial coverage',()=>{
 for(const st of [740,9210])for(const d of [-100,0,100])assert.equal(reefCapCoverage(d,st,0),0);
 for(const st of [870,1155,3100,8790,9100])assert.equal(reefCapCoverage(-2,st,0),0);
 assert.equal(reefCapCoverage(10,3100,0),1);assert.equal(reefCapCoverage(10,3100,.7),1);assert.equal(reefCapCoverage(10,3100,1),0);
 assert(reefCapCoverage(0,1155,.5)>0&&reefCapCoverage(0,1155,.5)<1);
});
test('actual moving ocean frame caps obey physical portal exit and submerged entry in both directions',()=>{
 const id='coral-passage',seg=buildWorldRouteGeometry(WORLD_MAP_GRAPH).segments.find(s=>s.id===id),h=createElevationProfileSampler(seg.elevationProfile),surface=createWorldRideSurface(new Map([[id,createWorldRoadLayout(seg,(_,d)=>h(d))]])),sample=s=>surface.sample({id,ratio:s/10000,direction:1},0,{}),group=new T.Group(),reef=createReef(T,group,sample),root=group.children[0],cap=root.children.filter(x=>x.geometry?.type==='CircleGeometry');assert.equal(cap.length,2);assert.notEqual(cap[0].material,cap[1].material);
 for(const [s,i,expectVisible,expectStation] of [[870,1,true,null],[9100,1,true,9210],[9110,1,true,9210],[9120,1,false,9210],[9079,0,true,null],[850,0,true,740],[840,0,true,740],[830,0,false,740],[3100,0,true,null],[3100,1,true,null]]){reef.update(s,5,85);group.updateMatrixWorld(true);const c=cap[i],uniforms=c.material.uniforms,st=uniforms.uStation.value;assert.equal(c.visible,expectVisible);if(expectStation!==null)assert.equal(st,expectStation);assert.equal(uniforms.uSurface.value,sample(0).y-1.6);assert.match(c.material.fragmentShader,/capCoverage/);assert.match(c.material.vertexShader,/modelMatrix/);const top=c.position.y+43;assert(top>uniforms.uSurface.value+.2);assert.equal(reefCapCoverage(uniforms.uSurface.value-top,st,0),0);if(expectStation!==null)assert.equal(reefCapCoverage(20,st,0),0);if(s===3100)assert.equal(reefCapCoverage(20,st,0),1);}
});
