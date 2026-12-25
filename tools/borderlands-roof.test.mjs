import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../assets/vendor/three/0.160.0/build/three.module.js';
import {readFileSync} from 'node:fs';
import {makeBorderlandsSlatePixels,decorateBorderlandsRoof,createBorderlandsSlateMaterial} from '../assets/borderlands-roof.mjs';
const roof=(hip=false)=>{const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(hip?[-.5,0,-.5,.5,0,-.5,.5,0,.5,-.5,0,.5,0,1,-.28,0,1,.28]:[-.5,0,-.5,.5,0,-.5,0,1,-.5,-.5,0,.5,.5,0,.5,0,1,.5],3));g.setIndex(hip?[0,1,4,1,2,5,1,5,4,2,3,5,3,0,4,3,4,5]:[2,1,0,3,4,5,2,0,3,3,5,2,1,2,5,5,4,1,0,1,4,4,3,0]);g.computeVertexNormals();return g;};
const dimensions={width:6.3,depth:6.2,height:2.15,wallHeight:3.35};
const triangles=g=>{const p=g.getAttribute('position'),ix=g.index?.array,n=ix?.length??p.count,out=[];for(let i=0;i<n;i+=3){out.push(Array.from({length:3},(_,j)=>{const k=ix?ix[i+j]:i+j;return [p.getX(k),p.getY(k),p.getZ(k)].join(',');}).sort().join('|'));}return out.sort();};
test('procedural slate is bounded, deterministic, subdued and has staggered joints',()=>{
 const a=makeBorderlandsSlatePixels(),b=makeBorderlandsSlatePixels();assert.equal(a.size,256);assert.deepEqual(a.data,b.data);assert.equal(a.data.length,256*256*4);
 const px=(x,y)=>a.data[(y*256+x)*4];assert.ok(px(16,0)<px(16,16));assert.ok(px(0,16)<px(16,16));assert.ok(px(16,48)<px(0,48));
 assert.ok(a.data.every((x,i)=>i%4!==3||x===255));assert.ok(Math.min(...a.data.subarray(0,20000))>=120);
});
test('gable and hip use the exact original roof triangles and bounds, flat outward normals and sensible UV groups',()=>{
 for(const hip of [false,true]){const original=roof(hip),before=triangles(original),dec=decorateBorderlandsRoof(THREE,original,{...dimensions,hip});assert.deepEqual(triangles(dec),before);assert.deepEqual(triangles(original),before);assert.equal(dec.attributes.position.count,dec.attributes.uv.count);assert.ok(dec.attributes.uv.array.every(Number.isFinite));original.computeBoundingBox();dec.computeBoundingBox();assert.deepEqual(dec.boundingBox,original.boundingBox);
 const norm=dec.attributes.normal;for(let i=0;i<norm.count;i+=3){const q=norm.getY(i);if(hip)assert.ok(q>0,'hip outward normal must point up');if(!hip&&i<6)assert.equal(q,0);}
 assert.equal(dec.groups.reduce((n,g)=>n+g.count,0),dec.attributes.position.count);assert.equal(dec.groups.some(g=>g.materialIndex===1),!hip);assert.equal(dec.groups.length,hip?1:2);
 }
});
test('roof materials share one texture and do not grow the geometry',()=>{
 const slate=createBorderlandsSlateMaterial(THREE,0x464c50);assert.equal(slate.map.isDataTexture,true);assert.equal(slate.map,slate.bumpMap);assert.equal(slate.map.image.width,256);assert.ok(slate.bumpScale<=.025);assert.ok(slate.roughness>=.8);
 const second=createBorderlandsSlateMaterial(THREE,0x5c514b,slate.map);assert.equal(second.map,slate.map);assert.notDeepEqual(slate.color,second.color);
});
test('wired only to ordinary Borderlands roof shapes, cache versions current, stone material has an async color fallback',()=>{
 const module=readFileSync(new URL('../assets/ride-settlement-kit.js',import.meta.url),'utf8'),ride=readFileSync(new URL('../ride.html',import.meta.url),'utf8'),sw=readFileSync(new URL('../sw.js',import.meta.url),'utf8');
 assert.match(module,/if\(style==='borderlands'&&\['tuesday-border-route','tuesday-border-close'\]\.includes\(site\.id\)\)borderlandsRoof\(/);assert.match(module,/stoneReady/);const v=ride.match(/ride-settlement-kit\.js\?v=(\d+)/)?.[1];assert.ok(Number(v)>=10);assert.ok(sw.includes(`ride-settlement-kit.js?v=${v}`));assert.match(sw,/borderlands-roof\.mjs\?v=1/);
});
import {planSettlementKit,mountSettlementKit} from '../assets/ride-settlement-kit.js';
test('native material construction has nonblack stone fallback during async loading and reuses texture after load',()=>{
 let finish;const stone=new THREE.Texture(),T={...THREE,TextureLoader:class{load(_url,onLoad){finish=onLoad;return stone;}}};
 const samples=Array.from({length:240},(_,i)=>({x:i*15,y:1,z:0,tx:1,tz:0,segmentProgressMeters:i*15,segmentId:'tuesday-border-route'}));
 const [site]=planSettlementKit({samples,ground:()=>1,near:(x,z)=>({d:Math.abs(z)}),isWater:()=>false,zones:[['tuesday-border-route',.38,'borderlands','farm']]});
 const scene=new THREE.Scene(),layer=mountSettlementKit(T,scene,[site]);layer.setDetail(35);layer.update({x:site.x,z:site.z},0);
 const mats=new Set(),roofs=[];scene.traverse(o=>{if(o.isMesh){for(const m of Array.isArray(o.material)?o.material:[o.material])if(m.bumpScale===.043)mats.add(m);if(o.name==='Borderlands slate and stone gables')roofs.push(o);}});
 assert.equal(roofs.length,2);assert.ok(mats.size);assert.ok(typeof finish==='function');
 for(const m of mats){assert.equal(m.map,null);assert.equal(m.bumpMap,null);assert.ok(m.color.r+m.color.g+m.color.b>.5);}
 assert.equal(roofs[0].material[0].map,roofs[1].material[0].map);
 finish();for(const m of mats){assert.equal(m.map,stone);assert.equal(m.bumpMap,stone);}
});
