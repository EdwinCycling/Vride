import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../assets/vendor/three/0.160.0/build/three.module.js';
import {cloudWind,contrailLife,createRideCloudLayers} from '../assets/ride-cloud-layers.js';

test('cloud wind follows the selected direction and strength',()=>{
 assert.deepEqual(cloudWind('north',0),{x:-0,z:0});
 assert.ok(cloudWind('east',3).x<0);
 assert.ok(cloudWind('south',3).z<0);
 assert.ok(cloudWind('west',3).x>0);
});
test('contrails form, spread and dissipate',()=>{
 assert.equal(contrailLife(0).opacity,0);
 assert.equal(contrailLife(30).opacity,1);
 assert.ok(contrailLife(100).width>contrailLife(10).width);
 assert.equal(contrailLife(160).opacity,0);
});
test('cloud layers follow weather, camera and simulated time',()=>{
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(),sun=new T.Vector3(1,.5,0);
 const fx=createRideCloudLayers(T,scene,sun,()=>0);
 camera.position.set(200,40,300);
 fx.update(0,camera,{cloud:1,dome:1,paint:0},.8,'east',3);
 const u=fx.layer.material.uniforms;
 assert.equal(u.uCover.value,1);assert.equal(u.uNight.value,.8);
 assert.ok(u.uCamera.value.equals(camera.position));assert.ok(u.uWind.value.x<0);
 fx.update(9,camera,{cloud:1,dome:1},0,'east',3);
 fx.update(15,camera,{cloud:1,dome:1},0,'east',3);
 assert.ok(u.uStyles.value.some(v=>v.y>0));
});
