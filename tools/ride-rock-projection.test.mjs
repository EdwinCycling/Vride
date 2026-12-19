import test from 'node:test';
import assert from 'node:assert/strict';
import { addSteepRockProjection } from '../assets/ride-rock-projection.js';
test('triplanar rock applies after the terrain shader, with no change to position',()=>{
 const shader={vertexShader:'#include <begin_vertex>',fragmentShader:'uniform sampler2D uRock;\nvec3 r1 = ORIGINAL;\nvec3 r2 = ORIGINAL;'};
 const mat={onBeforeCompile(s){s.fragmentShader=s.fragmentShader.replace('ORIGINAL','BASE');}};
 addSteepRockProjection(mat);
 mat.onBeforeCompile(shader);
 assert.match(shader.vertexShader,/vRockWallNormal/);
 assert.match(shader.fragmentShader,/vTerrainWorld\.zy/);
 assert.match(shader.fragmentShader,/mix\(r1,.*cliffBlend/);
 assert.match(shader.fragmentShader,/vec3 r1 = BASE;/);
 assert.doesNotMatch(shader.vertexShader,/transformed\s*=/);
});
