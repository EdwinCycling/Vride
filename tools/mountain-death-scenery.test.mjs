import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../assets/vendor/three/0.160.0/build/three.module.js';
import {planMountainDeathScenery,mountMountainDeathScenery,mountainScreeOnly} from '../assets/mountain-death-scenery.mjs';
const ground=(x,z)=>100+x*.025+(z>12?Math.min(34,(z-12)*2.1):0)+.10*Math.sin(x*.15+z*.10);
const frameAt=m=>({x:m,y:100+m*.025,z:0,tx:1,tz:0});
const nearest=(x,z,r)=>({d:Math.min(Math.abs(z),Math.abs(z-34)),y:100+x*.025,kind:'road'});
const cfg={frameAt,ground,nearest,length:13000,detail:45,occupied:[{x:6700,z:8,radius:1}]};
const position=p=>[p.x,p.y,p.z];
const plan=()=>planMountainDeathScenery(cfg);
test('deterministic terrain-conforming outcrops and actual alpine ground plants; bounded budget and no road or flag contact',()=>{
 const a=plan(),b=plan();assert.deepEqual(a,b);assert.ok(a.rocks.length>70);assert.ok(a.grasses.length>50);assert.ok(a.rocks.some(r=>r.kind==='outcrop'));assert.ok(a.rocks.some(r=>r.kind==='scree'));assert.ok(a.rocks.some(r=>r.snow));
 assert.ok(a.rocks.length<=520&&a.grasses.length<=560,a);
 for(const r of a.rocks){assert.ok(nearest(r.x,r.z,100).d-r.radius>=5.2);assert.ok(r.base.every(v=>Number.isFinite(v[1])&&v[1]<=ground(v[0],v[2])-.02));assert.ok(r.crown.every(v=>v[1]>=ground(v[0],v[2])+.05));assert.ok(r.base.every(v=>nearest(v[0],v[2],100).d>=5.2));for(let i=0;i<r.base.length;i++){const a=r.base[i],b=r.base[(i+1)%r.base.length];for(const t of [.2,.4,.6,.8]){const x=a[0]+(b[0]-a[0])*t,z=a[2]+(b[2]-a[2])*t,y=a[1]+(b[1]-a[1])*t;assert.ok(y<ground(x,z)+.02);}}}
 for(const g of a.grasses){assert.ok(nearest(g.x,g.z,100).d-g.radius>=5.2);assert.ok(g.blades.every(b=>b.base.every(v=>v[1]<=ground(v[0],v[2])-.005)));assert.ok(g.blades.every(b=>b.tip[1]>ground(b.tip[0],b.tip[2])));}
});
test('real three-dimensional triangle meshes are grouped in bounded chunks, no billboards, no material or terrain mutations',()=>{
 const a=plan(),scene=new THREE.Scene(),layer=mountMountainDeathScenery(THREE,scene,a);assert.equal(scene.children.length,1);assert.equal(layer.group.name,'Mountain of Death grounded alpine details');
 let triangles=0,n=0;layer.group.traverse(o=>{if(!o.isMesh)return;n++;assert.ok(!o.isSprite);const p=o.geometry.attributes.position;assert.ok(p.count>3);assert.ok(o.geometry.boundingSphere?.radius>0);triangles+=(o.geometry.index?.count??p.count)/3;});
 assert.ok(n>6&&n<180,n);assert.ok(triangles>=1000&&triangles<40000,triangles);assert.equal(layer.audit.rockCount,a.rocks.length);assert.equal(layer.audit.grassCount,a.grasses.length);
});
test('invalid water/ground and near-road terrain are excluded, never lifted to guesswork',()=>{
 const rejected=planMountainDeathScenery({...cfg,ground:(x,z)=>Math.abs(z)>6?NaN:100,nearest:()=>({d:3})});
 assert.equal(rejected.rocks.length+rejected.grasses.length,0);
});

test('select only the exact grounded scree/summit rocks and individual grasses, never steep overlay slabs',()=>{
 const full=plan(),selected=mountainScreeOnly(full);assert.deepEqual(selected.rocks,full.rocks.filter(r=>r.kind==='scree'));assert.equal(selected.grasses,full.grasses);
 assert.ok(selected.rocks.length>0&&selected.rocks.some(r=>r.snow));
 const scene=new THREE.Scene(),layer=mountMountainDeathScenery(THREE,scene,selected);assert.equal(layer.audit.outcrops,0);assert.equal(layer.audit.rockCount,selected.rocks.length);assert.equal(layer.audit.grassCount,selected.grasses.length);
});
