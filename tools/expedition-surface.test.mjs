import test from 'node:test';
import assert from 'node:assert/strict';
import {reefExposure,expeditionLightWeather,installExpeditionSurface,installCanopyLight} from '../assets/expedition-surface.mjs';
import {expeditionGroundOffset,expeditionForkClear} from '../assets/expedition-floor.mjs';
import {localWeather} from '../assets/route-climate.mjs';
import {blendWeather} from '../assets/ride-weather.mjs';
import {installSnowCover} from '../assets/snow-cover.mjs';
test('the reef blends at both portals and stays clear in the tunnel',()=>{
 for(const s of [-1,0,720,9230,10000,NaN])assert.equal(reefExposure(s),0);
 for(const s of [1020,3100,8890])assert.equal(reefExposure(s),1);
 for(const s of [850,9000])assert.ok(reefExposure(s)>0&&reefExposure(s)<1);
 const wx={sun:8,sunCol:[1,.7,.4],rain:1,hail:0,snow:0,storm:1,fog:.002,fogCol:[.5,.5,.5]};
 const profiles={overcast:wx};
 const entry=localWeather(wx,'coral-passage','coral-passage',false,{},profiles,blendWeather,.5);
 const inside=localWeather(wx,'coral-passage','coral-passage',true,{},profiles,blendWeather,1);
 assert.equal(entry.rain,.5);assert.equal(inside.rain+inside.hail+inside.snow+inside.storm,0);
 assert.equal(wx.rain,1);assert.equal(inside.fog,.006);
});
test('ground offsets and sun tint are bounded and do not mutate weather',()=>{
 const wx={sunCol:[1,.7,.4]};
 assert.equal(expeditionLightWeather(wx,'coast-west',1),wx);
 assert.notDeepEqual(expeditionLightWeather(wx,'emerald-canopy',1).sunCol,wx.sunCol);
 assert.deepEqual(wx.sunCol,[1,.7,.4]);
 for(const m of [0,100,9999]){
  assert.equal(expeditionGroundOffset(0,m,'emerald-canopy'),-.12);
  assert.ok(expeditionGroundOffset(20,m,'emerald-canopy')>-.19);
  assert.ok(expeditionGroundOffset(52,m,'fjord-frost')<-6);
 }
});
test('surface, canopy and snow shader hooks compose',()=>{
 const T={TextureLoader:class{load(){return {};}},RepeatWrapping:1,SRGBColorSpace:2};
 const mat=()=>({onBeforeCompile(){},customProgramCacheKey(){return 'base';}});
 const shader=()=>({uniforms:{},vertexShader:'#include <begin_vertex>',fragmentShader:'#include <color_fragment>\n#include <normal_fragment_maps>\n#include <metalnessmap_fragment>\n#include <normal_fragment_begin>\n#include <emissivemap_fragment>'});
 const m=installExpeditionSurface(T,mat(),'emerald-canopy','ground');
 installSnowCover(m,{value:.5},'ground');const s=shader();m.onBeforeCompile(s);
 assert.ok(s.vertexShader.includes('vExpWorld')&&s.vertexShader.includes('vWinter'));
 assert.ok(s.fragmentShader.includes('uExpSoil')&&s.fragmentShader.includes('uWinterDepth'));
 assert.ok(m.customProgramCacheKey().includes('winter'));
 const c=installCanopyLight(mat()),cs=shader();c.onBeforeCompile(cs);assert.ok(cs.vertexShader.includes('instanceMatrix'));
 const bank=installExpeditionSurface(T,mat(),'fjord-frost','bank'),bs=shader();bank.onBeforeCompile(bs);
 const cliff=installExpeditionSurface(T,mat(),'fjord-frost','cliff'),ks=shader();cliff.onBeforeCompile(ks);
 assert.equal(bs.uniforms.uExpRock,undefined);assert.ok(ks.uniforms.uExpRock);
 assert.ok(!bs.fragmentShader.includes('vec3 granite='));assert.ok(ks.fragmentShader.includes('vec3 granite='));
});

test('fork scenery excludes real apron interior and reserves scenery footprint',()=>{
 const fork={x:100,z:200};
 // The measured snow pole at station 5 is 7.19 m from the fork.
 assert.equal(expeditionForkClear(107.19,200,fork),false);
 assert.equal(expeditionForkClear(112.5,200,fork),false);
 assert.equal(expeditionForkClear(113.99,200,fork),false);
 assert.equal(expeditionForkClear(114.1,200,fork),true);
 assert.equal(expeditionForkClear(100,200,null),true);
});
