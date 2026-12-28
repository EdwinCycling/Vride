import test from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';import * as T from '../assets/vendor/three/0.160.0/build/three.module.js';import {loadSimulatedRoute} from '../assets/simulated-routes.mjs';import {COAST_CYCLE_META as meta,COAST_CYCLE_RUNS as runs} from '../assets/simulated-coast-cycle-source.mjs';import {createCoastCycleSurface,attachCoastCycleSurface,patchCoastCycleSurface,coastCyclePlainAsphaltOptions} from '../assets/simulated-coast-cycle-surface.mjs';const fetcher=async url=>({ok:true,json:async()=>JSON.parse(await readFile(url,'utf8'))}),ids=JSON.parse(await readFile(new URL('../assets/simulated-routes/index.json',import.meta.url),'utf8')).routes.filter(r=>r.region==='coast').map(r=>r.id);
test('public source cycle classification contains only proven continuous path material, width and taper',()=>{assert.equal(meta.sourceFiles,184);assert.equal(meta.transformErrors,0);assert.equal(meta.runCount,204);assert.equal(meta.routes[0].supportedCycleM,29180);assert.equal(meta.routes[1].supportedCycleM,29390);for(const r of runs){assert([1,2].includes(r.class));assert(r.sourceLengthM>=30&&r.widthM>=1.5&&r.widthM<=5);assert(r.points.length>=3);}const src=createCoastCycleSurface([0,0]);assert.equal(src.at(0,0),null);});
test('all six coast routes source visual type attached to unchanged road geometry, no unknown fill',async()=>{for(const id of ids){const r=await loadSimulatedRoute(id,{fetcher}),src=createCoastCycleSurface(r.terrainOriginEPSG28992),p=r.road.map(([x,y,z])=>({x,y,z})),g=new T.BufferGeometry(),pts=new Float32Array(p.length*6);for(let i=0;i<p.length;i++){pts.set([p[i].x-3.5,p[i].y,p[i].z,p[i].x+3.5,p[i].y,p[i].z],i*6);}g.setAttribute('position',new T.BufferAttribute(pts,3));const before=Buffer.from(pts.buffer).toString('base64'),stats=attachCoastCycleSurface(T,g,p,src,7);assert(stats&&stats.rows>300&&stats.asphalt>0&&stats.pavers>0);assert(stats.coveredM>r.stations.lengthM*.35);assert(stats.coveredM<r.stations.lengthM*.95);assert(stats.minWidth>=1.5&&stats.maxWidth<=5);assert.equal(Buffer.from(pts.buffer).toString('base64'),before);assert.equal(stats.physicalRoadChanged,false);for(let i=0;i<p.length;i++){const a=g.attributes.aCoastCycle;assert.equal(a.getX(i*2),a.getX(i*2+1));assert.equal(a.getY(i*2),a.getY(i*2+1));assert.equal(a.getZ(i*2),a.getZ(i*2+1));if(!src.at(p[i].x,p[i].z))assert.equal(a.getX(i*2),0);}console.log(id,stats);g.dispose();}});
test('shader uses unmarked texture and anti-aliased pavers and reversible visual width only',()=>{const sh={uniforms:{},vertexShader:'#include <begin_vertex>',fragmentShader:'#include <map_fragment>'},plain={},gravel={},enabled={value:1};patchCoastCycleSurface(sh,plain,gravel,7,enabled);assert.equal(sh.uniforms.uCoastCyclePlain.value,plain);assert.equal(sh.uniforms.uCoastCycleWidth.value,7);assert(sh.fragmentShader.includes('uCoastCycleEnabled')&&sh.fragmentShader.includes('fwidth')&&sh.fragmentShader.includes('neutralMargin'));assert(sh.vertexShader.includes('aCoastCycle'));enabled.value=0;assert.equal(sh.uniforms.uCoastCycleEnabled.value,0);});

test('maintained coastal asphalt reuses only calibrated unpainted source map without altering geometry, seed or paint',async()=>{
 const scan={},normal={},aggregate={diffuse:scan,normal},old=coastCyclePlainAsphaltOptions(aggregate,false),maintained=coastCyclePlainAsphaltOptions(aggregate,true);
 assert.deepEqual(old,{scan,suppressHarshCracks:true,centerLine:false,edgeLines:false,maintainedSurface:false});
 assert.deepEqual(maintained,{...old,maintainedSurface:true});
 assert.deepEqual(coastCyclePlainAsphaltOptions(null,true),{centerLine:false,edgeLines:false,maintainedSurface:false});
 const html=await readFile(new URL('../ride.html',import.meta.url),'utf8'),start=html.indexOf('function asphaltTex('),end=html.indexOf('function wetTex()',start),src=html.slice(start,end);
 const capture=opts=>{
  let seed=1234567;const log=[];
  const g={fillStyle:null,scale(...a){log.push(['scale',...a]);},drawImage(...a){log.push(['drawImage',...a]);},fillRect(...a){log.push(['fillRect',this.fillStyle,...a]);},createLinearGradient(...a){const o={stops:[],addColorStop(...s){this.stops.push(s);}};log.push(['gradient',a,o.stops]);return o;},beginPath(){},moveTo(){},lineTo(){},stroke(){log.push(['stroke']);}};
  const canvas2d=()=>[{},g],rnd=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/2**32;};
  const THREE={CanvasTexture:class {},RepeatWrapping:1,SRGBColorSpace:'srgb'},XMAS=false,MAX_ANISO=4,imgAsphalt=scan;
  const bake=eval('('+src.trim()+')');bake(opts);return {log,seed};
 };
 const a=capture(old),b=capture(maintained);
 assert.equal(a.seed,b.seed);assert.equal(a.log.length,b.log.length);
 const oldAlpha=['rgba(8,8,12,0.22)','rgba(0,0,0,0.17)','rgba(18,18,20,0.13)'];
 const newAlpha=['rgba(8,8,12,0.13)','rgba(0,0,0,0.065)','rgba(18,18,20,0.045)'];
 let expected=JSON.stringify(a.log);for(let i=0;i<oldAlpha.length;i++)expected=expected.replaceAll(oldAlpha[i],newAlpha[i]);
 assert.equal(JSON.stringify(b.log),expected);assert(!b.log.some(x=>x[0]==='stroke'));
 assert(html.includes('coastCyclePlainAsphaltOptions(simAsphaltAggregate,coastCycleMaintainedFinish)'));
 assert(html.includes('coastCycleModule.patchCoastCycleSurface(s,coastCyclePlainMap,coastCycleGravelMap,roadHalfWidth*2,coastCycleEnabled,true)'));
});
