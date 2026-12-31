import {test} from 'node:test';
import assert from 'node:assert/strict';
import {WORLD_MAP_GRAPH} from '../assets/world-map-graph.js';
import {buildWorldRouteGeometry} from '../assets/world-route-geometry.js';
import {createElevationProfileSampler} from '../assets/world-route-runtime.js';
import {makeRoadSamples} from '../assets/world-roadbed.js';
import {sourceSampler} from '../assets/landscape-objects/placement-context.mjs';
import {sampleSandWindField,SAND_WIND_RIPPLE_GLSL} from '../assets/landscape-objects/sand-wind-material.mjs';
import {patchSaharaDuneShading} from '../assets/sahara-dune-shading.js';
import {saharaDuneRelief,saharaRidingGround} from '../assets/sahara-dunes.js';
const graph=buildWorldRouteGeometry(WORLD_MAP_GRAPH),profiles=new Map(),samples=makeRoadSamples(graph.segments,(p,m)=>{if(!profiles.has(p))profiles.set(p,createElevationProfileSampler(p));return profiles.get(p)(m)}),source=sourceSampler(samples);
const points=[];for(let m=1000;m<=9000;m+=125){const q=source('sahara-dunes',m);assert.ok(q);for(let lateral=-40;lateral<=40;lateral+=10)points.push({m,x:q.x-q.tz*lateral,z:q.z+q.tx*lateral})}
const range=arr=>[Math.min(...arr),Math.max(...arr)];
test('existing source path in metres includes different dune-ripple intervals, coherent quiet sand and subtle sediment patches without material seams',()=>{
 const measured=points.map(({m,x,z})=>{const p=sampleSandWindField(x,z),e=.01,along=sampleSandWindField(x+.81*e,z+.59*e),across=sampleSandWindField(x-.59*e,z+.81*e);assert.deepEqual(p,sampleSandWindField(x,z));assert.ok(Object.values(p).every(Number.isFinite));return {m,...p,along:(along.phase-p.phase)/e,across:(across.phase-p.phase)/e,toneStep:Math.abs(along.tone-p.tone),envelopeStep:Math.abs(along.envelope-p.envelope)}});
 const low=measured.filter(p=>p.envelope<.20).length,high=measured.filter(p=>p.envelope>.70).length,sp=range(measured.map(p=>2*Math.PI/p.along));const env=range(measured.map(p=>p.envelope)),tone=range(measured.map(p=>p.tone)),shape=range(measured.map(p=>p.shape)),lateral=range(measured.map(p=>p.across));
 assert.ok(low>=measured.length*.12&&high>=measured.length*.12);assert.ok(sp[0]>.24&&sp[1]<.41&&sp[1]-sp[0]>.075);assert.ok(lateral[0]<-.5&&lateral[1]>.5);assert.ok(env[0]>=.055-1e-8&&env[1]<=.95+1e-8&&tone[0]<.05&&tone[1]>.95);assert.ok(shape.every(x=>Math.abs(x)<1.15));
 assert.ok(measured.every(p=>p.toneStep<.005&&p.envelopeStep<.005));
 console.log({points:measured.length,quiet:low,defined:high,wavelength:sp,phaseLateral:lateral,envelope:env,tone,shape});
 for(const m of [2500,5000]){const site=points.filter(p=>p.m===m),values=site.map(p=>sampleSandWindField(p.x,p.z));assert.ok(site.length);console.log({m,source:source('sahara-dunes',m),envelope:range(values.map(v=>v.envelope)),tone:range(values.map(v=>v.tone))});}
});
test('shader uses the same selected coherent field in colour and normal, fades both with derivatives; no displacement or new images',()=>{
 const THREE={Vector4:class{constructor(...v){this.v=v}}};const old=`uniform sampler2D uSand;\nvoid main(){float desert = smoothstep(5200.,5550.,-vTerrainWorld.x)*smoothstep(2050.,2300.,vTerrainWorld.z);if(desert > .001){vec2 sandP=vTerrainWorld.xz;vec3 sand=vec3(1.);sand*=1.+(.111*sin(phase)+.036*sin(2.*phase-.56))*nearGrain;gc=mix(gc,sand,desert);}\nfoo*=mix(1., vShade, uSunAmt);\n#include <color_fragment>\n#include <normal_fragment_maps>\n}`;
 const shader={uniforms:{},fragmentShader:old,vertexShader:'unchanged vertex source'};patchSaharaDuneShading(shader,THREE,samples);const f=shader.fragmentShader;assert.equal(shader.vertexShader,'unchanged vertex source');assert.equal(shader.uniforms.uVrideSaharaVariety.value,1);assert.match(f,/if\(uVrideSaharaVariety>.5\)return vrideSandWindRipple\(p\)/);assert.match(f,/vec2 r=vrideSelectedSaharaRipple\(p\);return r.x\*r.y/);assert.match(f,/vec2 selectedSaharaRipple=vrideSelectedSaharaRipple\(dp\)/);assert.match(f,/\.0032\*selectedSaharaRipple.x/);assert.match(f,/desert\*mix\(detail,selectedSaharaRipple.y,uVrideNaturalRipple\)/);assert.match(SAND_WIND_RIPPLE_GLSL,/1\.-smoothstep\(\.26,2\.4,fwidth\(phase\)\)/);assert.match(f,/if\(uVrideSaharaVariety>.5\) sand\*=mix\(vec3\(\.94,\.92,\.89\),vec3\(1\.05,1\.06,1\.06\),vrideSandSedimentTone\(sandP\)\);\s+gc=mix\(gc,sand,desert\);/);assert.doesNotMatch(SAND_WIND_RIPPLE_GLSL,/texture2D|sampler2D|time|position\s*=/);
 const missing={uniforms:{},fragmentShader:old,vertexShader:'unchanged'};patchSaharaDuneShading(missing,THREE,[]);assert.equal(missing.fragmentShader,old);
});
test('all sampled old geometric sand ground and actual route profile remain untouched by the material evaluator',()=>{
 const snapshot=points.map(({m,x,z})=>{const q=source('sahara-dunes',m);return [q.y,saharaDuneRelief(x,z),saharaRidingGround(q.y,Math.hypot(x-q.x,z-q.z),saharaDuneRelief(x,z))]});
 for(const p of points)sampleSandWindField(p.x,p.z);assert.deepEqual(points.map(({m,x,z})=>{const q=source('sahara-dunes',m);return [q.y,saharaDuneRelief(x,z),saharaRidingGround(q.y,Math.hypot(x-q.x,z-q.z),saharaDuneRelief(x,z))]}),snapshot);
});
