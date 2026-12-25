import test from 'node:test';
import assert from 'node:assert/strict';
import {buildStelvioLimestoneMask,patchStelvioLimestone} from '../assets/stelvio-limestone.mjs';
import {addSteepRockProjection} from '../assets/ride-rock-projection.js';

const p=(segmentId,x,z,segmentProgressMeters)=>({segmentId,x,z,segmentProgressMeters});
function value(mask,x,z){
 const ix=Math.round((x-mask.minX)/mask.step),iz=Math.round((z-mask.minZ)/mask.step);
 return ix<0||iz<0||ix>=mask.width||iz>=mask.height?0:mask.data[iz*mask.width+ix];
}
test('limestone follows separate Alpine legs and fades away from the slopes',()=>{
 const mask=buildStelvioLimestoneMask([
  p('stelvio-ai-climb',0,0,0),p('stelvio-ai-climb',100,0,100),
  p('unrelated',1500,0,0),
  p('stelvio-ridge-continuation',3000,0,0),p('stelvio-ridge-continuation',3100,0,100)
 ]);
 assert.equal(value(mask,48,0),255);
 assert.ok(value(mask,48,500)>0&&value(mask,48,500)<255);
 assert.equal(value(mask,48,760),0);
 assert.equal(value(mask,1500,0),0,'no artificial connection between separate legs');
 assert.equal(buildStelvioLimestoneMask([p('unrelated',0,0,0)]),null);
});

test('material patch uses the actual triplanar rock and a slope mask',()=>{
 const THREE={DataTexture:class{},Vector4:class{},RedFormat:1,UnsignedByteType:2,LinearFilter:3};
 const mask=buildStelvioLimestoneMask([p('stelvio-ai-climb',0,0,0),p('stelvio-ai-climb',100,0,100)]);
 const shader={uniforms:{},vertexShader:'#include <begin_vertex>',fragmentShader:'vec3 r1 = source;\nfloat snowAmt = smoothstep(0.35, 0.65, vMix.y + (l3 - 0.3) * 0.8);\n#include <roughnessmap_fragment>'};
 const material={onBeforeCompile(s){patchStelvioLimestone(s,THREE,mask);}};
 addSteepRockProjection(material,{alpineOnly:true});
 material.onBeforeCompile(shader);
 assert.ok(shader.uniforms.uStelvioLimestone);
 const definition=shader.fragmentShader.indexOf('vec3 ridgeRead'),use=shader.fragmentShader.indexOf('mix(ridgeRead,coarseStone');
 assert.ok(definition>=0&&use>definition);
 assert.match(shader.fragmentShader,/abs\(faceNormal.y\)/);
});
