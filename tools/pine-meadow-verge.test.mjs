import {test} from 'node:test';
import assert from 'node:assert/strict';
import {pineMeadowVergeSegment,patchPineMeadowVerge} from '../assets/pine-meadow-verge.mjs';
test('Pine meadow is restricted to the two paved Pine approaches',()=>{
 for(const id of ['east-bay-to-pine-trailhead','pine-trailhead-to-hill'])assert.equal(pineMeadowVergeSegment(id),true);
 for(const id of ['pine-hollow-mtb','coast-east','greenfell-climb','coral-passage','pienza-route',''])assert.equal(pineMeadowVergeSegment(id),false);
});
test('Pine meadow patch only changes existing verge color expression',()=>{
 const shader={uniforms:{uWinterDepth:{value:0}},vertexShader:'unchanged',fragmentShader:'original climate\ndiffuseColor.rgb*=mix(fineGravel*vec3(.86,.85,.77),matched,grass);\nexisting snow'};
 patchPineMeadowVerge(shader,{x:3564,y:528});
 assert.equal(shader.vertexShader,'unchanged');
 assert.deepEqual(shader.uniforms.uPineVergeCenter.value,[3564,528]);
 assert.equal(shader.uniforms.uWinterDepth.value,0);
 assert.match(shader.fragmentShader,/smoothstep\(15\.,29\./);
 assert.match(shader.fragmentShader,/original climate/);
 assert.match(shader.fragmentShader,/existing snow/);
});

test('current production wiring retains snow callbacks and exact Pine approach scope; diagnostic only disables',async()=>{
 const {readFile}=await import('node:fs/promises');const ride=await readFile(new URL('../ride.html',import.meta.url),'utf8'),sw=await readFile(new URL('../sw.js',import.meta.url),'utf8');
 assert(ride.includes("hasPinePavedApproach=worldRouteGraph.segments.some(segment=>['east-bay-to-pine-trailhead','pine-trailhead-to-hill'].includes(segment.id))"));assert(ride.includes("!XMAS&&pineMeadowNode&&hasPinePavedApproach&&(!testTrainerEnabled||localTestParams?.get('qaPineMeadow')!=='off')"));assert(!ride.includes("get('qaPineMeadow')==='on'"));assert(ride.includes('worldVergeMaterial.onBeforeCompile.call(this,shader,renderer);pineMeadowModule.patchPineMeadowVerge(shader,pineMeadowNode)'));assert(ride.includes("installSnowCover(worldVergeMaterial,winterDepth,'verge')"));assert(ride.includes('pineMeadowModule?.pineMeadowVergeSegment(segment.id)?pineMeadowMaterial:worldVergeMaterial'));assert(ride.includes('pine-meadow-verge.mjs?v=1')&&sw.includes('/assets/pine-meadow-verge.mjs?v=1'));
});
