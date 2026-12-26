import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../assets/vendor/three/0.160.0/build/three.module.js';
import {createMeteorSchedule,createRideMeteors} from '../assets/ride-shooting-stars.js';

test('meteors appear briefly at night and fade before the next event',()=>{
 const schedule=createMeteorSchedule(()=>.5);
 let state,seen=0;
 for(let time=0;time<=70000;time+=100){
  state=schedule.update(time,1);
  if(state){seen++;assert.ok(state.progress>=0&&state.progress<=1);assert.ok(state.opacity>=0&&state.opacity<=1);}
 }
 assert.ok(seen>10&&seen<40);
 assert.equal(schedule.update(70100,0),null);
 assert.equal(schedule.update(70200,1),null);
 schedule.reset();
 assert.equal(schedule.update(0,1),null);
});

test('meteor follows the camera and disappears in daylight or after a long pause',()=>{
 const scene=new T.Scene(),camera=new T.PerspectiveCamera();
 camera.position.set(12,4,30);
 const fx=createRideMeteors(T,scene,()=>0);
 const meteor=scene.getObjectByName('Ride time shooting star');
 for(let time=0;time<=4200;time+=100)fx.update(time,1,camera);
 assert.equal(meteor.visible,true);
 assert.ok(meteor.position.equals(camera.position));
 assert.ok(meteor.material.uniforms.opacity.value>0);
 fx.update(4300,0,camera);
 assert.equal(meteor.visible,false);
 fx.update(20000,1,camera);
 assert.equal(meteor.visible,false);
 fx.reset();
 assert.equal(meteor.visible,false);
});
