import test from 'node:test';
import assert from 'node:assert/strict';
import {WEATHER_OPTIONS,extendWeatherProfiles,blendWeather,showerVariation} from '../assets/ride-weather.mjs';
import {hasBlackCentre} from '../assets/ride-render-guard.mjs';
import {isRideSelectionOption} from '../assets/route-library-data.mjs';

test('weather ranges include rain, hail, snow, fog and night with gradual transitions',()=>{
 const base=(rain=0,snow=0)=>({sun:5,hemi:4,fog:.001,dome:1,cloud:1,rays:0,rain,snow,expo:.5,ground:1,
  domeH:[1,1,1],domeZ:[.5,.5,.5]});
 const w=extendWeatherProfiles({golden:base(),overcast:base(),rain:base(1),snow:base(0,1),mist:base(),starry:base()});
 assert(WEATHER_OPTIONS.every(([id])=>w[id]));
 assert(w.drizzle.rain<w.lightRain.rain&&w.lightRain.rain<w.rain.rain);
 assert(w.lightHail.hail<w.hail.hail&&w.hail.hail<w.heavyHail.hail);
 assert(w.lightSnow.snow<w.snow.snow&&w.snow.snow<w.heavySnow.snow);
 assert(w.storm.storm>0&&w.storm.expo<w.rain.expo&&w.cloudRide.fog>w.mist.fog);
 assert.equal(w.starry.stars,1);
 assert.equal(blendWeather(w.golden,w.rain,.5).rain,.5);
 for(let t=0;t<100;t++)assert(showerVariation(t)>0&&showerVariation(t)<=1);
});
test('black-frame recovery ignores normal darkness and isolated dark pixels',()=>{
 const dark=[0,0,0],light=[40,50,60];
 assert(hasBlackCentre(Array(5).fill(dark),[light,light,dark]));
 assert(!hasBlackCentre(Array(5).fill(dark),[dark,dark,dark]));
 assert(!hasBlackCentre([light,light,dark,dark,dark],[light,light,light]));
});
test('ride selection hides short connectors while keeping climbs and time trials',()=>{
 assert(!isRideSelectionOption({id:'summit-connector',type:'collection',distanceMeters:2800}));
 assert(!isRideSelectionOption({id:'short',type:'segment',distanceMeters:400}));
 assert(isRideSelectionOption({id:'climb',type:'climb',distanceMeters:2800}));
 assert(isRideSelectionOption({id:'trial',type:'time-trial',distanceMeters:2800}));
 assert(!isRideSelectionOption({id:'preview',startable:false,distanceMeters:20000}));
});

test('render guard routes normal direct and failed composer retries through the supplied regional renderer',async()=>{
 const {createRideRenderGuard}=await import('../assets/ride-render-guard.mjs');
 const counts={direct:0,composer:0,raw:0};let dark=false;
 const gl={drawingBufferWidth:101,drawingBufferHeight:101,isContextLost:()=>false,RGBA:1,UNSIGNED_BYTE:1,readPixels(x,y,w,h,format,type,pixel){const edge=x<=16||x>=84||y>=90;pixel.fill(dark&&!edge?0:80);}};
 const renderer={getContext:()=>gl,render:()=>{counts.raw++;},setRenderTarget:()=>{},domElement:{addEventListener:()=>{}}};
 const T={Raycaster:class{},Vector2:class{},Vector3:class{},Box3:class{}};
 const guard=createRideRenderGuard(T,renderer,{}, {},{renderDirect:()=>{counts.direct++;dark=false;}}),composer={render:()=>{counts.composer++;dark=true;}};
 guard.render(false,null,0);assert.deepEqual(counts,{direct:1,composer:0,raw:0});
 guard.render(true,composer,3001);guard.render(true,composer,6002);assert.deepEqual(counts,{direct:2,composer:2,raw:0});
 guard.render(true,composer,6003);assert.deepEqual(counts,{direct:3,composer:2,raw:0});
});
