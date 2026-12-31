import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {WORLD_MAP_GRAPH} from '../assets/world-map-graph.js';
import {isBorderlandsPavedRoad,borderlandsAsphaltWeight,borderlandsAsphaltAttribute,installBorderlandsAsphalt} from '../assets/borderlands-asphalt.mjs';
const html=readFileSync(new URL('../ride.html',import.meta.url),'utf8');
test('Only the physical Borderlands main and closing roads change; all other source edges untouched',()=>{
 const accepted=WORLD_MAP_GRAPH.segments.filter(isBorderlandsPavedRoad);
 assert.deepEqual(accepted.map(s=>s.id).sort(),['tuesday-border-close','tuesday-border-route']);
 assert.equal(accepted.reduce((m,s)=>m+s.lengthMeters,0),33888);
 for(const source of accepted){assert.equal(isBorderlandsPavedRoad({...source,roadFinish:'limestone-gravel'}),false);assert.equal(isBorderlandsPavedRoad({...source,nativeRouteSection:true}),false);}
});
test('Source station feather is symmetric; hard endpoints match original junction material and no paint introduced',()=>{
 const edge=WORLD_MAP_GRAPH.segments.find(isBorderlandsPavedRoad),length=100;
 assert.equal(borderlandsAsphaltWeight(0,length),0);assert.equal(borderlandsAsphaltWeight(100,length),0);
 assert.equal(borderlandsAsphaltWeight(14,length),.5);assert.equal(borderlandsAsphaltWeight(86,length),.5);
 const uv=new Float32Array([0,0,1,1.4,0,5,1,10]);
 for(const unpainted of [true,false]){const a=borderlandsAsphaltAttribute(edge,uv,length,unpainted);assert.equal(a.length,12);assert.deepEqual([...a.slice(0,3)],[0,0,unpainted?0:1]);assert.ok(Math.abs(a[3]-.5)<1e-6);assert.equal(a[6],1);assert.equal(a[9],0);}
 assert.ok(borderlandsAsphaltAttribute({...edge,id:'other'},uv,length,false).every(v=>v===0));
});
test('Scoped matched scan shader keeps prior hooks, original paint band, normal map and weather colour',()=>{
 const mat={onBeforeCompile(shader){shader.uniforms.previous=1;},customProgramCacheKey(){return 'old';}};
 const diffuse={},normal={};assert.throws(()=>installBorderlandsAsphalt(mat,{diffuse}));installBorderlandsAsphalt(mat,{diffuse,normal});
 const shader={uniforms:{},vertexShader:'#include <begin_vertex>',fragmentShader:'#include <color_fragment>\n#include <normal_fragment_maps>'};mat.onBeforeCompile(shader);
 assert.equal(shader.uniforms.previous,1);assert.equal(shader.uniforms.borderAsphaltDiffuse.value,diffuse);assert.equal(shader.uniforms.borderAsphaltNormal.value,normal);assert.match(shader.fragmentShader,/paintL.*smoothstep\(/);assert.match(shader.fragmentShader,/vBorderAsphalt.z/);assert.match(shader.fragmentShader,/aggregate\*=diffuse\*/);assert.match(shader.fragmentShader,/getTangentFrame/);assert.doesNotMatch(shader.fragmentShader,/\bfloat\s+patch\b/);assert.match(shader.fragmentShader,/float borderMacroVariation=/);assert.match(shader.fragmentShader,/#include <normal_fragment_maps>/);assert.match(mat.customProgramCacheKey(),/^old\|borderlands/);
 assert.match(html,/if\(borderlandsRoadMaterial&&borderAsphaltModule.isBorderlandsPavedRoad\(segment\)\)return borderlandsRoadMaterial/);assert.match(html,/registerWorldAsphalt\(borderlandsRoadMaterial\)/);assert.match(html,/if\(material===borderlandsRoadMaterial\)geometry.setAttribute\('aBorderAsphalt'/);
});
