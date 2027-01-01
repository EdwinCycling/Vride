import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../assets/vendor/three/0.160.0/build/three.module.js';
import {createRideHeadlamp,readRideHeadlamp,syncRideHeadlamp} from '../assets/ride-headlamp.mjs';
import {createRideTimeScene} from '../assets/ride-time-scene.js';

test('same shared factory mounts one spotlight and its own target per scene',()=>{
 const world=new T.Scene(),native=new T.Scene();
 const source=createRideHeadlamp(T,world),local=createRideHeadlamp(T,native);
 for(const [scene,lamp] of [[world,source],[native,local]]){
  assert.equal(scene.children.filter(o=>o.isSpotLight).length,1);
  assert.equal(lamp.parent,scene);assert.equal(lamp.target.parent,scene);
  assert.equal(lamp.name,'Ride time bicycle headlamp');
  assert.equal(lamp.intensity,0);assert.equal(lamp.visible,true);
  assert.equal(lamp.color.getHex(),0xffedc8);assert.equal(lamp.distance,45);
  assert.equal(lamp.angle,.29);assert.equal(lamp.penumbra,.72);assert.equal(lamp.decay,1.33);
 }
 assert.notEqual(source.target,local.target);assert.notEqual(source,local);
});

test('one local owner follows source headlamp pose and exact intensity with XZ offset only',()=>{
 const world=new T.Scene(),native=new T.Scene();
 const source=createRideHeadlamp(T,world),local=createRideHeadlamp(T,native);
 source.position.set(1123.8,87.97,-655);source.target.position.set(1150,88.9,-600);
 source.intensity=540;source.color.set(0xffedc8);
 const state=readRideHeadlamp(source);
 assert.ok(Object.isFrozen(state)&&Object.isFrozen(state.position)&&Object.isFrozen(state.target)&&Object.isFrozen(state.color));
 assert.equal(syncRideHeadlamp(local,state,[1000,-600]),true);
 assert.deepEqual(local.position.toArray(),[source.position.x-1000,87.97,-55]);
 assert.deepEqual(local.target.position.toArray(),[150,88.9,0]);
 assert.equal(local.intensity,540);assert.deepEqual(local.color.toArray(),source.color.toArray());
 assert.deepEqual(source.position.toArray(),[1123.8,87.97,-655]);assert.equal(source.target.parent,world);
 for(let i=0;i<8;i++){source.intensity=i%2?0:390;syncRideHeadlamp(local,readRideHeadlamp(source),[1000,-600]);}
 assert.equal(local.intensity,0);assert.equal(local.visible,true);assert.equal(native.children.length,2);
 assert.equal(local.target.parent,native);assert.equal(world.children.length,2);
});

test('missing or malformed shared state switches intensity off safely without changing target ownership',()=>{
 const scene=new T.Scene(),lamp=createRideHeadlamp(T,scene);
 lamp.intensity=540;assert.equal(syncRideHeadlamp(lamp,null,[0,0]),false);assert.equal(lamp.intensity,0);
 lamp.intensity=540;assert.equal(syncRideHeadlamp(lamp,{...readRideHeadlamp(lamp),position:[1,NaN,3]},[0,0]),false);
 assert.equal(lamp.intensity,0);assert.equal(lamp.target.parent,scene);assert.equal(lamp.visible,true);
 lamp.intensity=540;assert.equal(syncRideHeadlamp(lamp,readRideHeadlamp(lamp),[Infinity,0]),false);assert.equal(lamp.intensity,0);
});

test('night, day, fog and day use the same actual time-scene headlamp state in native',()=>{
 const scene=new T.Scene();scene.fog=new T.FogExp2(0x7799aa,.0007);scene.background=new T.Color(0x7799aa);
 const camera=new T.PerspectiveCamera(),sun=new T.DirectionalLight(),hemi=new T.HemisphereLight(),sunDir=new T.Vector3(1,.5,0),sky={visible:true,material:{uniforms:{sunPosition:{value:sunDir.clone()}}}};
 const readout={hidden:true,dataset:{},querySelector(){return {textContent:''};}},renderer={toneMappingExposure:1};
 const skyUniforms={uH:{value:new T.Vector3(.5,.6,.7)},uZ:{value:new T.Vector3(.1,.2,.3)},uA:{value:0},uPaint:{value:0}};
 const weather={sun:10,hemi:2.2,fogCol:[.5,.6,.7],dome:0,expo:1};
 const fx=createRideTimeScene(T,{scene,camera,sky,dome:null,sun,sunDir,hemi,renderer,readout});
 const native=new T.Scene(),local=createRideHeadlamp(T,native),offset=[1000,-600];
 let frame=0;const base={elapsed:0,route:'ventoux-road-20',pose:{x:1123,y:87,z:-655,tx:1,tz:0},roadAhead:{x:1150,y:89,z:-600},weather,skyUniforms,now:Date.UTC(2026,11,22,12)};
 const settle=options=>{for(let i=0;i<120;i++){fx.step({...base,...options,renderAt:frame+=250});assert.equal(syncRideHeadlamp(local,fx.headlampState(),offset),true);}};
 settle({mode:'dark'});assert.ok(local.intensity>539);assert.deepEqual(local.target.position.toArray(),[150,88.9,0]);
 const source=scene.children.find(o=>o.isSpotLight);
 assert.equal(local.intensity,source.intensity);assert.deepEqual(local.position.toArray(),[source.position.x-offset[0],source.position.y,source.position.z-offset[1]]);
 settle({mode:'noon'});assert.equal(local.intensity,0);
 settle({mode:'standard',weather:{...weather,fog:.022}});assert.equal(local.intensity,390);
 settle({mode:'standard'});assert.equal(local.intensity,0);assert.equal(native.children.filter(o=>o.isSpotLight).length,1);assert.equal(scene.children.filter(o=>o.isSpotLight).length,1);
});
