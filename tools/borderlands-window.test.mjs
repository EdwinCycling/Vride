import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../assets/vendor/three/0.160.0/build/three.module.js';
import {readFileSync} from 'node:fs';
import {makeBorderlandsWindowPixels,createBorderlandsWindowMaterial} from '../assets/borderlands-window.mjs';
import {planSettlementKit,mountSettlementKit} from '../assets/ride-settlement-kit.js';
test('restrained window texture is deterministic with a muted vertical divider and brighter sky above the room',()=>{
 const a=makeBorderlandsWindowPixels(),b=makeBorderlandsWindowPixels();assert.deepEqual(a.data,b.data);assert.equal(a.size,128);assert.equal(a.data.length,128*128*4);
 const rgb=(x,y)=>Array.from(a.data.slice((y*128+x)*4,(y*128+x)*4+3)),lum=(x,y)=>rgb(x,y).reduce((a,b)=>a+b)/3;
 assert.ok(lum(30,104)>lum(30,22)+15);assert.ok(lum(64,64)>lum(30,64)+35);assert.ok(lum(60,64)<lum(64,64));assert.ok(lum(34,66)<130);assert.ok(a.data.every((x,i)=>i%4!==3||x===255));
});
test('single shared glass surface, no transparency, no reflection probes or emissive windows',()=>{
 const m=createBorderlandsWindowMaterial(THREE);assert.ok(m.map.isDataTexture);assert.equal(m.map.image.width,128);assert.equal(m.transparent,false);assert.equal(m.envMap,null);assert.equal(m.emissive.getHex(),0);assert.ok(m.roughness>=.55);assert.equal(m.bumpMap,null);
});
function mount(id){const T={...THREE,TextureLoader:class{load(){return new THREE.Texture();}}};const samples=Array.from({length:240},(_,i)=>({x:i*15,y:1,z:0,tx:1,tz:0,segmentProgressMeters:i*15,segmentId:id}));const [site]=planSettlementKit({samples,ground:()=>1,near:(x,z)=>({d:Math.abs(z)}),isWater:()=>false,zones:[[id,.38,'borderlands','farm']]});const scene=new T.Scene(),layer=mountSettlementKit(T,scene,[site]);layer.setDetail(35);layer.update({x:site.x,z:site.z},0);return scene;}
const round=a=>a.map(v=>+v.toFixed(5));
test('actual mounted ordinary Borderlands house uses existing two front/four side panes, exact old transforms and one material',()=>{
 const scene=mount('tuesday-border-route'),panes=[];scene.traverse(o=>{if(o.isMesh&&o.name==='Borderlands divided window glass')panes.push(o);});assert.equal(panes.length,6);assert.ok(panes.every(p=>p.geometry===panes[0].geometry&&p.material===panes[0].material));
 const front=panes.filter(p=>p.scale.z===.04).map(p=>[round(p.position.toArray()),round(p.scale.toArray())]);
 assert.deepEqual(front,[[[-1.769,1.55,3.135],[.83,1,.04]],[[1.769,1.55,3.135],[.83,1,.04]]]);
 const sides=panes.filter(p=>p.scale.x===.031).map(p=>[round(p.position.toArray()),round(p.scale.toArray())]);
 assert.deepEqual(sides,[[[-3.139,1.45,-1.2],[.031,.89,.73]],[[-3.139,1.45,1.32],[.031,.89,.73]],[[3.139,1.45,-1.2],[.031,.89,.73]],[[3.139,1.45,1.32],[.031,.89,.73]]]);
 const other=mount('other-fictional-road');let count=0;other.traverse(o=>{if(o.name==='Borderlands divided window glass')count++});assert.equal(count,0);
});
test('module and cache are wired together without changing public routes outside this visual scope',()=>{
 const ride=readFileSync(new URL('../ride.html',import.meta.url),'utf8'),sw=readFileSync(new URL('../sw.js',import.meta.url),'utf8');const v=ride.match(/ride-settlement-kit\.js\?v=(\d+)/)?.[1];assert.ok(Number(v)>=11);assert.ok(sw.includes(`ride-settlement-kit.js?v=${v}`));assert.match(sw,/borderlands-window\.mjs\?v=1/);
});
