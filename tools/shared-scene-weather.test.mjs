import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as T from '../assets/vendor/three/0.160.0/build/three.module.js';
import {createSharedSceneWeather} from '../assets/shared-scene-weather.mjs';
import {createRideCloudLayers} from '../assets/ride-cloud-layers.js';
import {createRideWeatherEffects} from '../assets/ride-weather-effects.mjs';
import {extendWeatherProfiles,blendWeather} from '../assets/ride-weather.mjs';
import {openSkyStrength} from '../assets/landscape-sky.js';

function fixture(){
 const host=new T.Scene(),native=new T.Scene(),other=new T.Scene(),group=new T.Group(),offset={value:new T.Vector3()};
 const hostCamera=new T.PerspectiveCamera(),localCamera=new T.PerspectiveCamera();hostCamera.position.set(1230,80,-630);localCamera.position.set(30,80,-30);
 const sky=new T.Mesh(),dome=new T.Mesh(),rain=new T.LineSegments(),snow=new T.Points();
 dome.position.copy(hostCamera.position);rain.visible=true;snow.visible=false;rain.geometry.setDrawRange(0,42);snow.geometry.setDrawRange(0,17);
 host.add(sky,dome,rain,snow);
 const clouds=createRideCloudLayers(T,host,new T.Vector3(1,.5,0),()=>.37,{worldOffset:offset});
 const weather=createRideWeatherEffects(T,host,{value:900},offset);
 clouds.update(0,hostCamera,{cloud:.58,dome:.58},0,'west',4,100);
 const objects=[sky,dome,clouds.owner,rain,snow,...weather.presentationObjects];
 const args={hostScene:host,group,objects,worldOffset:offset.value},lease=createSharedSceneWeather(args);
 return {host,native,other,group,offset,hostCamera,localCamera,sky,dome,rain,snow,clouds,weather,objects,args,lease};
}
function assertOwnership(f,owner){
 assert.equal(f.group.parent,owner);assert.equal(owner.children.filter(c=>c===f.group).length,1);
 for(const c of f.objects){assert.equal(c.parent,f.group);assert.equal(f.group.children.filter(o=>o===c).length,1);}
 for(const s of [f.host,f.native,f.other].filter(s=>s!==owner)){assert.ok(!s.children.includes(f.group));assert.ok(!s.children.some(c=>f.objects.includes(c)));}
}

test('one original host atmosphere is leased intact; world cell pose and shader uniforms survive transfer',()=>{
 const f=fixture(),{lease,clouds}=f;assertOwnership(f,f.host);const before=clouds.cloudState().cells;
 const matrix=new T.Matrix4();clouds.layer.getMatrixAt(0,matrix);const firstMatrix=matrix.toArray(),mesh=clouds.layer,atlas=mesh.material.uniforms.uNoise.value;
 let adds=0;f.group.addEventListener('added',()=>adds++);
 assert.equal(lease.present(f.native,f.localCamera,f.hostCamera),true);assertOwnership(f,f.native);
 assert.deepEqual(f.offset.value.toArray(),[1200,0,-600]);assert.deepEqual(f.group.position.toArray(),[-1200,0,600]);
 f.native.updateMatrixWorld(true);assert.deepEqual(f.dome.getWorldPosition(new T.Vector3()).toArray(),f.localCamera.position.toArray());
 clouds.layer.getMatrixAt(0,matrix);assert.deepEqual(matrix.toArray(),firstMatrix);assert.deepEqual(clouds.cloudState().cells,before);
 assert.equal(clouds.layer.material.uniforms.uWeatherOrigin,f.offset);assert.equal(clouds.layer.material.uniforms.uNoise.value,atlas);
 assert.equal(f.weather.presentationObjects[0].material.uniforms.uWeatherOrigin,f.offset);
 for(let i=0;i<20;i++){f.localCamera.position.x+=1;f.hostCamera.position.x+=1;assert.equal(lease.present(f.native,f.localCamera,f.hostCamera),true);}
 assert.equal(adds,1);assert.equal(lease.diagnostics().transfers,1);assert.equal(f.rain.visible,true);assert.equal(f.snow.visible,false);
 assert.equal(f.rain.geometry.drawRange.count,42);assert.equal(f.snow.geometry.drawRange.count,17);
 assert.equal(lease.restore(),true);assertOwnership(f,f.host);assert.deepEqual(f.offset.value.toArray(),[0,0,0]);assert.deepEqual(f.group.position.toArray(),[0,0,0]);
 assert.equal(lease.restore(),true);assert.equal(adds,2);
});
test('weather reflection borrow and thrown native reparent both restore originals without splitting',()=>{
 const f=fixture(),{lease}=f;lease.present(f.native,f.localCamera,f.hostCamera);
 const env=new T.Scene();assert.throws(()=>lease.withHostObjects(env,[f.sky,f.dome],()=>{assert.equal(f.sky.parent,env);assert.equal(f.dome.parent,env);throw Error('PMREM');}),/PMREM/);assertOwnership(f,f.host);
 assert.equal(lease.diagnostics().valid,true);assert.deepEqual(f.offset.value.toArray(),[0,0,0]);
 f.group.addEventListener('added',()=>{if(f.group.parent===f.native)throw Error('failed owner add');});
 assert.equal(lease.present(f.native,f.localCamera,f.hostCamera),false);assertOwnership(f,f.host);assert.equal(lease.diagnostics().valid,true);
});
test('bad camera and external ownership corruption fail closed to the host without duplicates',()=>{
 const f=fixture();f.lease.present(f.native,f.localCamera,f.hostCamera);f.localCamera.position.x=NaN;
 assert.equal(f.lease.present(f.native,f.localCamera,f.hostCamera),false);assertOwnership(f,f.host);
 f.localCamera.position.x=30;f.lease.present(f.native,f.localCamera,f.hostCamera);f.other.add(f.rain);
 assert.equal(f.lease.present(f.native,f.localCamera,f.hostCamera),false);assertOwnership(f,f.host);
});
test('fair cloud density is independent of blue-sky tint and rain/overcast remain grey',()=>{
 const p=(dome=1)=>({dome,cloud:1,paint:0,rain:0,snow:0,fog:.0007,sun:6,hemi:4,expo:.5,ground:1,domeH:[1,1,1],domeZ:[.4,.4,.4]});
 const w=extendWeatherProfiles({golden:p(0),overcast:p(),rain:{...p(),rain:1},snow:{...p(),snow:1},mist:p(),starry:p()});
 assert.equal(w.partlyCloudy.dome,.58);assert.equal(w.partlyCloudy.cloud,.58);assert.ok(w.partlyCloudy.skyDome<.2);
 assert.ok(openSkyStrength(w.lightCloud)>.9);assert.ok(openSkyStrength(w.partlyCloudy)>.8);assert.equal(openSkyStrength(w.overcast),0);assert.equal(openSkyStrength(w.rain),0);assert.equal(openSkyStrength(w.partlyCloudy,1),0);
 const mid=blendWeather(w.partlyCloudy,w.overcast,.5);assert.ok(mid.skyDome>w.partlyCloudy.skyDome&&mid.skyDome<w.overcast.skyDome);
 assert.equal(w.cloudRide.skyDome,1);
});
test('host owns the complete atmosphere and native disables its own sky only after a successful lease',async()=>{
 const [ride,native,world,cloud,effects,sw]=await Promise.all(['ride.html','assets/ventoux-runtime/ride-scene.mjs','assets/ventoux-runtime/world-scene.mjs','assets/ride-cloud-layers.js','assets/ride-weather-effects.mjs','sw.js'].map(x=>readFile(new URL('../'+x,import.meta.url),'utf8')));
 assert.match(ride,/objects:\[sky,dome,\.\.\.\(openSky\?\[openSky\.layer\]:\[\]\),rideCloudLayers\.owner,rainMesh,snowMesh,\.\.\.weatherFx\.presentationObjects,\.\.\.rideTimeFx\.presentationObjects\]/);
 assert.match(ride,/sharedWeatherPresentation\.withHostObjects\(envScene,\[sky,dome\],bake\)/);
 assert.match(ride,/if\(!ventouxRendered\)sharedWeatherPresentation\.restore\(\)/);
 assert.match(ride,/mod\(position \+ fall \* uTime - \(cameraPosition\+uWeatherOrigin\), 30\.\)/);
 assert.match(effects,/mod\(p-\(cameraPosition\+uWeatherOrigin\),34\.\)/);
 assert.match(cloud,/vec3 world=centre\+position\*vCellRadii-uWeatherOrigin/);
 assert.match(native,/if\(sharedWeather&&!sharedWeather\.present\(scene,camera,hostCamera\)\)\{sky\.setVisible\(true\);return false;\}/);
 assert.match(native,/sky\.setVisible\(!sharedWeather\)/);assert.match(native,/surfaceWeather\.apply\(lighting\.surfaceWeather\)/);
 assert.match(world,/finally\{if\(!presented\)lighting\?\.weatherPresentation\?\.restore\(\);\}/);
 assert.match(sw,/shared-scene-weather\.mjs\?v=1/);assert.match(sw,/ride-cloud-layers\.js\?v=6/);
});

test('shared weather dome uses the same display conversion as the cloud volumes, not raw linear output',async()=>{
 const ride=await readFile(new URL('../ride.html',import.meta.url),'utf8');const dome=ride.slice(ride.indexOf('const dome = new THREE.Mesh'),ride.indexOf('const rainU ='));
 assert.match(dome,/gl_FragColor = vec4\(col, uA\);\s*#include <tonemapping_fragment>\s*#include <colorspace_fragment>/);
});
test('snow clouds use neutral and cool daylight radiance instead of the original warm sunset tint',()=>{
 const p=(dome=1)=>({dome,cloud:1,paint:0,rain:0,snow:0,fog:.0007,sun:6,hemi:4,expo:.5,ground:1,domeH:[1,1,1],domeZ:[.4,.4,.4],cLit:[1,1,1],cDark:[.5,.5,.5]});
 const w=extendWeatherProfiles({golden:p(0),overcast:p(),rain:{...p(),rain:1},snow:{...p(),snow:1,cLit:[1.7,1.2,1.05],cDark:[.34,.4,.62]},mist:p(),starry:p()});
 for(const k of ['lightSnow','snow','heavySnow']){assert.ok(w[k].cLit[0]<=w[k].cLit[1]&&w[k].cLit[1]<=w[k].cLit[2]);assert.ok(w[k].cDark[0]<=w[k].cDark[1]&&w[k].cDark[1]<=w[k].cDark[2]);}
 assert.equal(w.snow.snow,.65);assert.equal(w.heavySnow.snow,1);
});
