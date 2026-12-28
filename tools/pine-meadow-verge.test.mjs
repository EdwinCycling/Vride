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
