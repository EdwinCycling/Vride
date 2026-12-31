import {test} from 'node:test';
import assert from 'node:assert/strict';
import {saharaEntrySegments,patchSaharaDuneShading} from '../assets/sahara-dune-shading.js';
const points=[];for(let m=0;m<=10000;m+=5)points.push({segmentId:'sahara-dunes',segmentProgressMeters:m,x:-5300-m*.1,z:2200+m*.05});
const THREE={Vector4:class{constructor(...v){this.v=v}}};
test('sand footprint samples only the actual short entrance and exit',()=>{const result=saharaEntrySegments(points);assert.equal(result.length,12);assert.ok(result.every(p=>p.length===4&&p.every(Number.isFinite)));assert.ok(result[0][0]<-5300&&result.at(-1)[0]<-6200);assert.equal(saharaEntrySegments([]).length,0)});
test('shader preserves base material and geometry, applies sand mask, local shade taper, and replaces only sand normals',()=>{
 const shader={uniforms:{},fragmentShader:'float desert = smoothstep(5200.,5550.,-vTerrainWorld.x)*smoothstep(2050.,2300.,vTerrainWorld.z);\nfoo *= mix(1., vShade, uSunAmt);\n#include <color_fragment>\n#include <normal_fragment_maps>'};
 patchSaharaDuneShading(shader,THREE,points);assert.equal(shader.uniforms.uVrideSaharaEntry.value.length,12);assert.match(shader.fragmentShader,/vrideSaharaFootprint\(vTerrainWorld.xz\)/);assert.match(shader.fragmentShader,/desert\*\(1.-smoothstep\(70.,165.,vTerrainDist\)\)/);assert.match(shader.fragmentShader,/normal,duneMacroNormal,desert\*\.94/);assert.match(shader.fragmentShader,/#include <normal_fragment_maps>/);
});
test('natural ripple shares a discontinuous directional field for colour and real dune normals, preserving old uniform A/B branch',()=>{
 const old='float desert = smoothstep(5200.,5550.,-vTerrainWorld.x)*smoothstep(2050.,2300.,vTerrainWorld.z);\n sand *= 1.+(.111*sin(phase)+.036*sin(2.*phase-.56))*nearGrain;\nfoo *= mix(1., vShade, uSunAmt);\n#include <color_fragment>\n#include <normal_fragment_maps>';
 const shader={uniforms:{},fragmentShader:old};patchSaharaDuneShading(shader,THREE,points);
 assert.equal(shader.uniforms.uVrideNaturalRipple.value,1);assert.match(shader.fragmentShader,/vrideSaharaRippleColor\(sandP\)/);assert.match(shader.fragmentShader,/\.0032\*selectedSaharaRipple.x/);assert.match(shader.fragmentShader,/mix\(detail,selectedSaharaRipple.y,uVrideNaturalRipple\)/);assert.equal(shader.uniforms.uVrideSaharaVariety.value,1);assert.match(shader.fragmentShader,/return vrideNaturalRipple\(p\)/);assert.match(shader.fragmentShader,/return vrideSandWindRipple\(p\)/);
 assert.match(shader.fragmentShader,/float shape=.*\*envelope;/);assert.match(shader.fragmentShader,/float phase=u\*21\.2/);
});
