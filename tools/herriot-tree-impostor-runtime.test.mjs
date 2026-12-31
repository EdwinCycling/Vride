import test from 'node:test';import assert from 'node:assert/strict';import * as T from '../assets/vendor/three/0.160.0/build/three.module.js';import {readFileSync} from 'node:fs';
import {mountHabitatLayer} from '../assets/landscape-habitats.js';import {herriotImpostorSpecies,impostorWorldWidth} from '../assets/herriot-tree-impostor-runtime.mjs';
const meta=JSON.parse(readFileSync(new URL('../assets/herriot-tree-impostors.json',import.meta.url),'utf8'));
const row=(x,edge,type,rank)=>({x,y:2,z:5,edge,type,rank,range:'tall',width:8,height:9,rotation:.3,biome:'countryside'});
test('matched cards are presentation-only, scoped to approved Herriot species with source owner preserved',()=>{
 const scene=new T.Scene(),map=new T.Texture(),alt=new T.Texture(),entries=[],items=[row(10,'herriot-dales-road','willow',.1),row(15,'herriot-dales-road','spruce',.7),row(25,'other','oak',.15),row(30,'herriot-askrigg-road','larch',.2)];
 const layer=mountHabitatLayer(T,scene,map,items,{herriotImpostors:{meta,texture:alt},registerTree:(mesh,i,p,m,presentation)=>entries.push({mesh,i,p,m:m.clone(),presentation})});
 const source=scene.children.find(o=>o.name==='Habitat tall'),matched=scene.children.find(o=>o.name.startsWith('Herriot shared-tree'));
 assert(source&&matched);assert.equal(matched.userData.placementDynamic,true);assert.equal(matched.geometry.attributes.position.count,4);assert.equal(source.geometry.attributes.position.count,8);
 assert.equal(entries.length,4);assert.equal(entries.filter(q=>q.presentation).length,2);assert.equal(herriotImpostorSpecies(items[2]),undefined);assert.equal(herriotImpostorSpecies(items[3]),undefined);
 for(const e of entries){const now=new T.Matrix4();source.getMatrixAt(e.i,now);assert(now.equals(e.m));}
 const first=entries.find(q=>q.p.type==='willow');assert.equal(source.geometry.attributes.aHerriotCardOwned.getX(first.i),1);
 const m=new T.Matrix4(),v=new T.Vector3(),q=new T.Quaternion(),scale=new T.Vector3();matched.getMatrixAt(0,m);m.decompose(v,q,scale);assert.deepEqual(v.toArray(),[10,2,5]);assert.ok(Math.abs(scale.x-impostorWorldWidth(first.p,meta.species.willow))<1e-5);assert.ok(Math.abs(scale.y-9)<1e-5);
 const initial=Array.from(source.instanceMatrix.array);first.presentation.setNearFade(.75);assert.equal(matched.geometry.attributes.aHerriotNearFade.getX(0),.75);assert.deepEqual(Array.from(source.instanceMatrix.array),initial);first.presentation.setNearFade(0);assert.equal(matched.geometry.attributes.aHerriotNearFade.getX(0),0);
 layer.setDetail(35);layer.update(0,0);assert.equal(matched.count,1);assert.equal(matched.visible,true);layer.setDetail(85);layer.update(0,0);assert.equal(matched.count,2);layer.update(10000,10000);assert.equal(matched.visible,false);
});
test('no alternate atlas and other regions retain the original card material and source geometry',()=>{const scene=new T.Scene(),texture=new T.Texture();mountHabitatLayer(T,scene,texture,[row(10,'other','oak',.1)],{herriotImpostors:{meta,texture:new T.Texture()}});assert.equal(scene.children.length,1);assert.equal(scene.children[0].geometry.attributes.aHerriotCardOwned,undefined);});
