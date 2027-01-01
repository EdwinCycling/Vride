import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../assets/vendor/three/0.160.0/build/three.module.js';
import {cloudWind,contrailLife,createRideCloudLayers,cloudWeatherProfile,createCloudAdvection,cloudQualityBudget,createCloudProfileTransition,planCloudCells,cloudCellRayInterval,CLOUD_CELL_LIMIT} from '../assets/ride-cloud-layers.js';
import {extendWeatherProfiles} from '../assets/ride-weather.mjs';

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
test('cloud profiles produce distinct cloud types that match precipitation',()=>{
 const clear=cloudWeatherProfile({cloud:0,dome:0,rain:0,snow:0,paint:0});
 const low=cloudWeatherProfile({cloud:.24,dome:.24,rain:0,snow:0,paint:0});
 const broken=cloudWeatherProfile({cloud:.58,dome:.58,rain:0,snow:0,paint:0});
 const overcast=cloudWeatherProfile({cloud:1,dome:1,rain:0,snow:0,paint:0});
 const rain=cloudWeatherProfile({cloud:1,dome:1,rain:.75,snow:0,paint:0});
 const storm=cloudWeatherProfile({cloud:1,dome:1,rain:1,storm:1,hail:0,paint:0});
 const lightHail=cloudWeatherProfile({cloud:1,dome:1,rain:0,storm:0,hail:.25,paint:0});
 const snow=cloudWeatherProfile({cloud:.8,dome:.4,rain:0,snow:.65,paint:0});
 const mist=cloudWeatherProfile({cloud:.3,dome:.6,fog:.0075,rain:0,paint:0});
 assert.deepEqual(clear.layers.map(layer=>layer.type),['none','none','none']);
 assert.equal(low.layers[0].type,'cumulus');
 assert.equal(broken.layers[1].type,'altocumulus');
 assert.equal(overcast.layers[0].type,'stratocumulus');
 assert.equal(overcast.layers[1].type,'altostratus');
 assert.equal(rain.layers[0].type,'nimbostratus');
 assert.equal(storm.layers[0].type,'cumulonimbus');
 assert.equal(storm.layers[2].type,'anvil');
 assert.equal(lightHail.layers[0].type,'cumulonimbus');
 assert.equal(snow.layers[0].type,'nimbostratus');
 assert.equal(mist.layers[0].type,'stratus');
 assert.equal(cloudWeatherProfile({cloud:1,dome:1,paint:1}).cover,0);
 assert.ok(low.layers[0].coverage<broken.layers[0].coverage);
 assert.ok(broken.layers[0].coverage<overcast.layers[0].coverage);
});
test('existing shared weather presets map to consistent sky families',()=>{
 const grey=(r,g,b)=>[r,g,b],profile=(values)=>({sun:5,hemi:4,expo:.5,ground:1,cloud:1,dome:1,rain:0,snow:0,hail:0,storm:0,fog:.0008,paint:0,domeH:grey(.7,.8,.9),domeZ:grey(.5,.6,.7),cLit:grey(1,1,1),cDark:grey(.4,.4,.4),fogCol:grey(.7,.8,.9),...values}),base={
  golden:profile({cloud:1,dome:0}),
  overcast:profile({cloud:1,dome:1}),
  rain:profile({cloud:1,dome:1,rain:1,cLit:grey(.6,.6,.7),cDark:grey(.3,.3,.4),fogCol:grey(.5,.5,.6)}),
  mist:profile({cloud:.3,dome:.6,fog:.0075}),
  snow:profile({cloud:.8,dome:.4,snow:1,fog:.0015}),
  starry:profile({cloud:0,dome:1,paint:1,stars:0,fog:.0005,fogCol:grey(.2,.3,.5)})
 };
 const weather=extendWeatherProfiles(base);
 assert.equal(cloudWeatherProfile(weather.lightCloud).layers[0].type,'cumulus');
 assert.equal(cloudWeatherProfile(weather.overcast).layers[0].type,'stratocumulus');
 assert.equal(cloudWeatherProfile(weather.drizzle).layers[0].type,'nimbostratus');
 assert.equal(cloudWeatherProfile(weather.lightHail).layers[0].type,'cumulonimbus');
 assert.equal(cloudWeatherProfile(weather.storm).layers[2].type,'anvil');
 assert.equal(cloudWeatherProfile(weather.lightSnow).layers[0].type,'nimbostratus');
 assert.equal(cloudWeatherProfile(weather.mist).layers[0].type,'stratus');
 assert.equal(cloudWeatherProfile(weather.starry).layers[0].type,'none');
});
test('weather-family changes settle briefly and cross-fade without moving cloud identity',()=>{
 const transition=createCloudProfileTransition({duration:1,settle:.2});
 const clear=cloudWeatherProfile({cloud:0,dome:0,paint:0});
 const rain=cloudWeatherProfile({cloud:1,dome:1,rain:.76,paint:0});
 assert.equal(transition.update(clear,0).mix,1);
 assert.equal(transition.update(rain,.1).mix,1);
 const started=transition.update(rain,.31);
 assert.equal(started.mix,0);
 assert.deepEqual(started.from.layers.map(layer=>layer.type),['none','none','none']);
 assert.deepEqual(started.to.layers.map(layer=>layer.type),['nimbostratus','nimbostratus','altostratus']);
 transition.update(rain,.56);
 const middle=transition.update(rain,.81);
 assert.ok(middle.mix>.4&&middle.mix<.6);
 transition.update(rain,1.06);
 const done=transition.update(rain,1.31);
 assert.equal(done.mix,1);
 assert.deepEqual(done.from.layers.map(layer=>layer.type),done.to.layers.map(layer=>layer.type));
});
test('cloud advection follows wind continuously and high clouds drift slower',()=>{
 const adv=createCloudAdvection();
 adv.update(0,'north',4);const a=adv.snapshot();
 adv.update(2,'north',4);const b=adv.snapshot();
 assert.ok(b.low.z>a.low.z);
 assert.ok(b.high.z>a.high.z);
 assert.ok(b.low.z-a.low.z>b.high.z-a.high.z);
 adv.update(3,'east',4);const c=adv.snapshot();
 assert.ok(c.low.x<b.low.x);
 assert.ok(Math.abs(c.low.x-b.low.x)<1);
 adv.update(4,'east',0);const d=adv.snapshot();
 assert.ok(d.low.x<c.low.x);
});
test('detail level changes only smooth volumetric sampling, not cloud identity or wind',()=>{
 const low=cloudQualityBudget(35),medium=cloudQualityBudget(55),high=cloudQualityBudget(100);
 assert.equal(low.effectiveSamples,2);assert.equal(medium.effectiveSamples,4);
 assert.equal(cloudQualityBudget(70).effectiveSamples,4);assert.equal(high.effectiveSamples,10);
 assert.ok(low.quarterWeight<medium.quarterWeight&&high.centreWeight>medium.centreWeight);for(const q of [low,medium,high,cloudQualityBudget(45),cloudQualityBudget(85)])assert.ok(Math.abs(q.sampleWeights.reduce((a,b)=>a+b,0)-1)<1e-8);
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(),fx=createRideCloudLayers(T,scene,new T.Vector3(1,.5,0),()=>.37);
 const weather={cloud:.58,dome:.58,rain:0,cLit:[1.1,1.1,1.1],cDark:[.5,.5,.5],fogCol:[.7,.8,.9]};
 fx.update(0,camera,weather,0,'north',4,100);const seed=fx.layer.material.uniforms.uSeed.value;
 const full=fx.layer.material.uniforms.uQuality.value,identity=fx.cloudState().profile.layers.map(x=>x.type);
 fx.update(1,camera,weather,0,'north',4,35);const reduced=fx.layer.material.uniforms.uQuality.value;
 fx.update(2,camera,weather,0,'north',4,100);const restored=fx.layer.material.uniforms.uQuality.value;
 assert.equal(full,1);assert.ok(reduced<full&&Math.abs(reduced-full)<.25);assert.ok(restored>reduced&&Math.abs(restored-reduced)<.25);
 assert.equal(fx.layer.material.uniforms.uSeed.value,seed);
 assert.deepEqual(fx.cloudState().profile.layers.map(x=>x.type),identity);
 assert.ok(fx.layer.material.uniforms.uDriftLow.value.y>0);
});

test('finite cloud cells are deterministic, sparse in fair sky, and have real depth',()=>{
 const cam={x:1000,y:2,z:600},drift={low:{x:0,z:0},mid:{x:0,z:0},high:{x:0,z:0}};
 const plan=(weather,eye=cam,wind=drift,seed=13.7)=>{const p=cloudWeatherProfile(weather);return planCloudCells({from:p,to:p,mix:1},eye,wind,seed);};
 const clear=plan({cloud:0,dome:0}),fair=plan({cloud:.24,dome:.24}),broken=plan({cloud:.58,dome:.58}),overcast=plan({cloud:1,dome:1}),storm=plan({cloud:1,dome:1,storm:1,rain:1});
 assert.equal(clear.length,0);assert.ok(fair.length>0&&fair.length<broken.length);assert.ok(overcast.length>fair.length&&storm.length<=CLOUD_CELL_LIMIT);
 assert.ok(fair.some(c=>c.type==='cumulus'&&c.radii[1]>200&&c.center[1]-c.radii[1]>400));
 assert.ok(storm.some(c=>c.type==='cumulonimbus'&&c.radii[1]>1800));
 assert.ok(overcast.some(c=>c.type==='stratocumulus'&&c.radii[0]>2*c.radii[1]));
 assert.ok(broken.every((c,i)=>!i||c.distance<=broken[i-1].distance));
 assert.equal(new Set(broken.map(c=>c.id)).size,broken.length);
 assert.deepEqual(broken,plan({cloud:.58,dome:.58}));
 assert.notDeepEqual(broken.map(c=>c.center),plan({cloud:.58,dome:.58},cam,drift,99).map(c=>c.center));
 const moved=plan({cloud:.58,dome:.58},{x:cam.x+30,y:cam.y,z:cam.z});
 const movedById=new Map(moved.map(c=>[c.id,c]));const stable=broken.filter(c=>movedById.has(c.id));
 assert.ok(stable.length>broken.length*.9);for(const c of stable)assert.deepEqual(c.center,movedById.get(c.id).center);
 const advected=plan({cloud:.58,dome:.58},cam,{...drift,low:{x:12,z:-5}}),byId=new Map(advected.map(c=>[c.id,c]));
 for(const c of broken.filter(c=>c.layer===0&&byId.has(c.id))){const d=byId.get(c.id);assert.ok(Math.abs(d.center[0]-c.center[0]-12)<1e-8);assert.ok(Math.abs(d.center[2]-c.center[2]+5)<1e-8);assert.deepEqual(d.radii,c.radii);}
});
test('ray meets a finite ellipsoid volume and depth changes with off-axis and inside camera',()=>{
 const center=[0,0,20],radii=[4,3,6];
 const straight=cloudCellRayInterval([0,0,0],[0,0,1],center,radii);assert.ok(Math.abs(straight.entry-14)<1e-8&&Math.abs(straight.exit-26)<1e-8);
 const off=cloudCellRayInterval([3,0,0],[0,0,1],center,radii);assert.ok(off.entry>14&&off.exit<26);
 assert.equal(cloudCellRayInterval([6,0,0],[0,0,1],center,radii),null);
 const inside=cloudCellRayInterval(center,[0,0,1],center,radii);assert.equal(inside.entry,0);assert.ok(Math.abs(inside.exit-6)<1e-8);
});
test('one owner contains one instanced cloud volume mesh, with no slab mesh; graphics detail preserves cell matrices',()=>{
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(),fx=createRideCloudLayers(T,scene,new T.Vector3(1,.5,0),()=>.37);
 const w={cloud:.58,dome:.58};fx.update(0,camera,w,0,'north',0,100);const first=fx.cloudState().cells;
 assert.equal(scene.children.length,1);assert.equal(fx.owner.children.filter(o=>o.isInstancedMesh).length,1);assert.ok(fx.layer.isInstancedMesh);assert.equal(fx.layer.count,first.length);
 fx.update(1,camera,w,0,'north',0,35);assert.deepEqual(fx.cloudState().cells,first);
 fx.update(2,camera,w,0,'north',0,100);assert.deepEqual(fx.cloudState().cells,first);
});
test('cold cloud renderer starts at requested quality without excess low-detail samples',()=>{
 const w={cloud:1,dome:1};
 for(const [detail,samples] of [[35,2],[70,4],[100,10]]){
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(),fx=createRideCloudLayers(T,scene,new T.Vector3(1,.5,0),()=>.37);
  fx.update(0,camera,w,0,'north',4,detail);
  assert.equal(fx.layer.material.uniforms.uQuality.value,detail/100);
  assert.equal(fx.cloudState().sampleBudget,samples);
  const before=fx.cloudState().cells;fx.update(0,camera,w,0,'north',4,detail===35?100:35);
  assert.deepEqual(fx.cloudState().cells,before);
  assert.equal(fx.layer.material.uniforms.uQuality.value,detail/100);
 }
});

test('storm volume clusters have connected broad bases, substantial billowing cores and attached spreading anvils',()=>{
 const camera={x:1000,y:2,z:600},drift={low:{x:0,z:0},mid:{x:0,z:0},high:{x:0,z:0}};
 const profile=cloudWeatherProfile({cloud:1,dome:1,storm:1,rain:1}),transition={from:profile,to:profile,mix:1};
 const cells=planCloudCells(transition,camera,drift,13.7);
 const grouped=new Map();for(const c of cells){assert.ok(c.stormId);const g=grouped.get(c.stormId)??[];g.push(c);grouped.set(c.stormId,g);assert.equal(c.driftLayer,0);}
 const complete=[...grouped.values()].filter(g=>g.some(c=>c.component==='base')&&g.some(c=>c.component==='core')&&g.some(c=>c.component==='anvil'));
 assert.ok(complete.length>2);assert.ok(cells.length<=CLOUD_CELL_LIMIT);assert.ok([...grouped.values()].every(g=>g.length===5));
 for(const g of complete){
  const base=g.find(c=>c.component==='base'),cap=g.find(c=>c.component==='anvil'),cores=g.filter(c=>c.component==='core');
  assert.ok(base.radii[0]>base.radii[1]*3&&base.radii[2]>base.radii[1]*2);
  assert.ok(cap.radii[0]>cap.radii[1]*5&&cap.radii[2]>cap.radii[1]*3);
  assert.ok(cores.every(c=>c.radii[0]>=c.radii[1]*.85&&c.radii[2]>=c.radii[1]*.8));
  assert.ok(cores.some(c=>c.center[1]-c.radii[1]*.74 < base.center[1]+base.radii[1]*.74&&Math.hypot(c.center[0]-base.center[0],c.center[2]-base.center[2])<base.radii[2]));
  assert.ok(cores.some(c=>c.center[1]+c.radii[1]*.74 > cap.center[1]-cap.radii[1]*.74&&Math.hypot(c.center[0]-cap.center[0],c.center[2]-cap.center[2])<cap.radii[2]));
 }
 const moved=new Map(planCloudCells(transition,camera,{low:{x:40,z:-10},mid:{x:-2,z:3},high:{x:0,z:0}},13.7).map(c=>[c.id,c]));
 for(const c of cells.filter(c=>moved.has(c.id))){const d=moved.get(c.id);assert.ok(Math.abs(d.center[0]-c.center[0]-40)<1e-8);assert.ok(Math.abs(d.center[2]-c.center[2]+10)<1e-8);assert.deepEqual(d.radii,c.radii);}
});
