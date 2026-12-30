import test from 'node:test';
import assert from 'node:assert/strict';
import {WORLD_MAP_GRAPH} from '../assets/world-map-graph.js';
import {createElevationProfileSampler} from '../assets/world-route-runtime.js';
import {createPineTerrainLedSegment,remapPineTerrainLedProfile} from '../assets/pine-terrain-led-layout.mjs';

const source=WORLD_MAP_GRAPH.segments.find(s=>s.id==='pine-hollow-mtb');
const oldY=createElevationProfileSampler(source.elevationProfile);
const cuts=[0,4200,6000,7950,10500,10950,15000];
const physical=[5467.432,849.604,1799.798,1246.814,448.465,4734.439];
const blocks=physical.map((len,i)=>({m0:cuts[i],m1:cuts[i+1],physical:len}));
test('terrain-led station profile uses physical length and retains landmark/extremum elevations',()=>{
 const remap=remapPineTerrainLedProfile(source.elevationProfile,oldY,blocks);
 assert.equal(remap.lengthMeters,physical.reduce((a,b)=>a+b,0));
 assert.ok(remap.profile.every((p,i)=>!i||p[0]>remap.profile[i-1][0]));
 const y=createElevationProfileSampler(remap.profile);
 let max=0,gain=0;
 for(let m=.25;m<=remap.lengthMeters;m+=.25){const dy=y(m)-y(m-.25);max=Math.max(max,Math.abs(dy/.25));gain+=Math.max(0,dy);}
 assert.ok(max<.2,`physical grade ${max}`);
 let oldGain=0;for(let m=.25;m<=source.lengthMeters;m+=.25)oldGain+=Math.max(0,oldY(m)-oldY(m-.25));
 assert.ok(Math.abs(gain-oldGain)<.5,`climb gain ${gain} vs ${oldGain}`);
 for(const b of remap.meta){assert.ok(Math.abs(y(b.newStart)-b.startY)<1e-6);assert.ok(Math.abs(y(b.newEnd)-b.endY)<1e-6);}
 assert.ok(Math.abs((y(.25)-y(0))-(oldY(.25)-oldY(0)))<.002);
});
test('untrimmed map graph cannot activate the private reauthoring',()=>assert.throws(()=>createPineTerrainLedSegment(source),/trimmed native roundabout source/));