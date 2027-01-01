import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../assets/vendor/three/0.160.0/build/three.module.js';
import {createRideTimeScene} from '../assets/ride-time-scene.js';

test('a nearby pacer uses the rider spotlight without an additive road decal',()=>{
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(),sun=new T.DirectionalLight(),hemi=new T.HemisphereLight();
 scene.background=new T.Color(0x7799aa);scene.fog=new T.FogExp2(0x7799aa,.0007);
 const sunDir=new T.Vector3(1,.5,0),sky={visible:true,material:{uniforms:{sunPosition:{value:sunDir.clone()}}}};
 const fx=createRideTimeScene(T,{scene,camera,sky,sun,sunDir,hemi,renderer:{toneMappingExposure:1},
  readout:{dataset:{},querySelector:()=>({textContent:''})}});
 const base={elapsed:0,route:'leuven',pose:{x:0,y:0,z:0,tx:0,tz:1},roadAhead:{x:0,y:0,z:25},
  weather:{sun:10,hemi:2.2,fogCol:[.5,.6,.7],dome:0,expo:1},
  skyUniforms:{uH:{value:new T.Vector3()},uZ:{value:new T.Vector3()},uA:{value:0},uPaint:{value:0}}};
 for(let i=0;i<100;i++)fx.step({...base,mode:'dark',renderAt:i*250});
 const root=new T.Group();scene.add(root);root.position.set(-5,0,-8);root.rotation.y=Math.PI/2;
 const lights=fx.bike(root);
 assert.ok(!lights.getObjectByName('Opponent headlight road beam'),'no oversized additive road plane');
 fx.updateOpponentHeadlamp([{root}],()=>({x:20,y:1,z:-8}));
 const player=scene.children.find(o=>o.isSpotLight&&o.name==='Ride time bicycle headlamp');
 const pacer=scene.children.find(o=>o.isSpotLight&&o.name==='Opponent bicycle headlamp');
 assert.ok(pacer);assert.equal(pacer.intensity,player.intensity);
 for(const key of ['distance','angle','penumbra','decay'])assert.equal(pacer[key],player[key],key);
 assert.deepEqual(pacer.color.toArray(),player.color.toArray());
 assert.ok(pacer.position.distanceTo(new T.Vector3(-4.2,.97,-8))<1e-8);
 assert.deepEqual(pacer.target.position.toArray(),[20,.9,-8]);
 const other=new T.Group();scene.add(other);other.position.set(12,0,0);
 fx.updateOpponentHeadlamp([{root:other},{root}]);
 assert.ok(pacer.position.distanceTo(new T.Vector3(-4.2,.97,-8))<1e-8,'existing rider retains its light');
 const opponentSpots=()=>scene.children.filter(o=>o.isSpotLight&&o.name==='Opponent bicycle headlamp');
 assert.equal(opponentSpots().filter(o=>o.intensity>0).length,2,'each nearby pacer has a physical light');
 root.visible=false;fx.updateOpponentHeadlamp([{root},{root:other}]);
 assert.equal(pacer.intensity,0,'hidden riders release their light');
 assert.ok(opponentSpots().some(o=>o.intensity>0&&o.position.distanceTo(new T.Vector3(12,.97,.8))<1e-8));
 const many=Array.from({length:7},(_,i)=>{const r=new T.Group();scene.add(r);r.position.x=i+1;return {root:r,pacerBeacon:{}};});
 fx.updateOpponentHeadlamp(many);
 assert.equal(opponentSpots().filter(o=>o.intensity>0).length,5,'all five configured pacers can be lit');
 assert.equal(opponentSpots().length,5,'the pool remains bounded');
 fx.updateOpponentHeadlamp([]);assert.ok(opponentSpots().every(o=>o.intensity===0));
});
