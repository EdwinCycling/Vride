import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../assets/vendor/three/0.160.0/build/three.module.js';
import {createSharedSceneSurfaceWeather} from '../assets/shared-scene-surface-weather.mjs';
const DAY={rough:1,tint:1,ground:1},RAIN={rough:.32,tint:.55,ground:.72};
const color=(r,g,b)=>new T.Color().setRGB(r,g,b);

test('wet pavement and ground use actual host profile, then dry restores exact authored bases',()=>{
 const system=createSharedSceneSurfaceWeather();
 const pavement=new T.MeshStandardMaterial({color:color(.7,.5,.4),roughness:.93});
 const ground=new T.MeshStandardMaterial({color:color(.3,.4,.6),roughness:1});
 const wall=new T.MeshStandardMaterial({color:color(.9,.6,.4),roughness:.8});
 const p=pavement.color.toArray(),g=ground.color.toArray(),w=wall.color.toArray();
 assert.equal(system.register(pavement,'pavement'),true);
 assert.equal(system.register(ground,'ground'),true);
 assert.equal(system.apply(RAIN),true);
 assert.deepEqual(pavement.color.toArray(),p.map(v=>v*.55));assert.equal(pavement.roughness,.32);
 assert.deepEqual(ground.color.toArray(),g.map(v=>v*.72));assert.equal(ground.roughness,1);
 assert.deepEqual(wall.color.toArray(),w);assert.equal(wall.roughness,.8);
 for(let i=0;i<20;i++)system.apply(RAIN);
 assert.deepEqual(pavement.color.toArray(),p.map(v=>v*.55));
 assert.deepEqual(ground.color.toArray(),g.map(v=>v*.72));
 system.apply(DAY);assert.deepEqual(pavement.color.toArray(),p);assert.equal(pavement.roughness,.93);
 assert.deepEqual(ground.color.toArray(),g);assert.equal(ground.roughness,1);
});

test('one material shared by several meshes is registered once; no shader/texture/identity mutation',()=>{
 const system=createSharedSceneSurfaceWeather(),material=new T.MeshStandardMaterial({color:color(.5,.4,.3),roughness:.23});
 const geometry=new T.BoxGeometry(),a=new T.Mesh(geometry,material),b=new T.Mesh(geometry,material);
 const compile=()=>{};material.onBeforeCompile=compile;const tex=new T.Texture();material.map=tex;
 assert.equal(system.register(a.material,'pavement'),true);assert.equal(system.register(b.material,'pavement'),false);
 assert.equal(system.register(material,'ground'),false);assert.equal(system.register(material,'wall'),false);
 system.apply(RAIN);assert.equal(material.roughness,.23);assert.equal(a.material,b.material);
 assert.equal(material.onBeforeCompile,compile);assert.equal(material.map,tex);
 const s=system.snapshot();assert.equal(s.count,1);assert.equal(s.pavement,1);assert.equal(s.ground,0);
 assert.equal(s.valid,true);assert.deepEqual(s.weather,RAIN);
 assert.equal(s.materials[0].uuid,material.uuid);assert.equal(s.materials[0].role,'pavement');
});

test('streamed clone inherits registered pristine template even if cloned while wet',()=>{
 const system=createSharedSceneSurfaceWeather(),template=new T.MeshStandardMaterial({color:color(.5,.7,.8),roughness:.9});
 const original=template.color.toArray();assert.equal(system.register(template,'ground'),true);system.apply(RAIN);
 const clone=template.clone();assert.deepEqual(clone.color.toArray(),original.map(v=>v*.72));
 assert.equal(system.register(clone,'ground',{baseMaterial:template}),true);
 assert.deepEqual(clone.color.toArray(),original.map(v=>v*.72));
 system.apply(DAY);assert.deepEqual(clone.color.toArray(),original);
 assert.equal(system.snapshot().count,2);
 clone.dispose();assert.equal(system.snapshot().count,1);
 const unregistered=new T.MeshStandardMaterial();assert.equal(system.register(unregistered,'pavement',{baseMaterial:template}),false);
 assert.equal(system.unregister(template),true);assert.equal(system.snapshot().count,0);
});

test('malformed profiles fail closed to dry baseline; non-standard/unrelated role not registered',()=>{
 const system=createSharedSceneSurfaceWeather(),p=new T.MeshStandardMaterial({color:color(.5,.6,.7),roughness:.89});
 assert.equal(system.register(new T.ShaderMaterial(),'ground'),false);
 assert.equal(system.register(p,'building'),false);assert.equal(system.register(p,'pavement'),true);
 const original=p.color.toArray();
 for(const input of [null,{rough:.32,tint:NaN,ground:.72},{rough:-1,tint:.55,ground:.72},{rough:.32,tint:.55,ground:2},{rough:.32,tint:.55}]){
  system.apply(RAIN);assert.equal(system.apply(input),false);
  assert.deepEqual(p.color.toArray(),original);assert.equal(p.roughness,.89);
  assert.equal(system.snapshot().valid,false);assert.deepEqual(system.snapshot().weather,DAY);
 }
 assert.equal(system.apply(DAY),true);assert.equal(system.snapshot().valid,true);
});

test('late independent material and unregister restore captured authored state without disposing shared texture',()=>{
 const system=createSharedSceneSurfaceWeather();system.apply(RAIN);
 const p=new T.MeshStandardMaterial({color:color(.7,.8,.9),roughness:.95});
 const original=p.color.toArray(),tex=new T.Texture();let disposed=0;tex.addEventListener('dispose',()=>disposed++);p.map=tex;
 assert.equal(system.register(p,'pavement'),true);assert.deepEqual(p.color.toArray(),original.map(v=>v*.55));
 assert.equal(system.unregister(p),true);assert.equal(system.unregister(p),false);
 assert.deepEqual(p.color.toArray(),original);assert.equal(p.roughness,.95);assert.equal(disposed,0);assert.equal(p.map,tex);
});


test('identical valid profile values skip material repaints; late registrations use current profile',()=>{
 const system=createSharedSceneSurfaceWeather(),p=new T.MeshStandardMaterial({color:color(.7,.5,.4),roughness:.93});
 let paints=0;const setRGB=p.color.setRGB.bind(p.color);p.color.setRGB=(...args)=>{paints++;return setRGB(...args);};
 assert.equal(system.register(p,'pavement'),true);assert.equal(paints,1);
 assert.equal(system.apply({...DAY}),true);assert.equal(paints,1);
 assert.equal(system.apply({...RAIN}),true);assert.equal(paints,2);
 for(let i=0;i<20;i++)assert.equal(system.apply({...RAIN}),true);
 assert.equal(paints,2);assert.equal(system.snapshot().valid,true);
 const late=new T.MeshStandardMaterial({color:color(.4,.6,.8),roughness:.9});
 const original=late.color.toArray();assert.equal(system.register(late,'pavement'),true);
 assert.deepEqual(late.color.toArray(),original.map(v=>v*.55));assert.equal(late.roughness,.32);
 assert.equal(system.apply({...RAIN}),true);assert.equal(paints,2);
 assert.equal(system.apply(DAY),true);assert.equal(paints,3);assert.equal(system.apply(DAY),true);assert.equal(paints,3);
});
