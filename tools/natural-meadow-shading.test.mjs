import test from 'node:test';
import assert from 'node:assert/strict';
import { naturalMeadowCoords, naturalMeadowWeight, patchNaturalMeadowShader } from '../assets/natural-meadow-shading.mjs';
import { patchLandscapeShader,makeLandscapeZones,landscapeZoneWeight } from '../assets/world-landscape-art.js';
import { WORLD_MAP_GRAPH } from '../assets/world-map-graph.js';
import { buildWorldRouteGeometry } from '../assets/world-route-geometry.js';
import { VALLEY_FRAME } from '../assets/native-valley-world.mjs';
const center=[VALLEY_FRAME.x,VALLEY_FRAME.z];
const source=`uniform sampler2D uRock; varying vec3 vTerrainWorld; varying float vTerrainDist;
void main() {
    vec3 gc = mix(texture2D(map, vMapUv).rgb, texture2D(map, vMapUv * 0.137).rgb, 0.15);
    gc *= 0.91 + 0.18 * l3;
    float meadowTexture=dot(r1,vec3(.30,.58,.12))*.20+l2*.50+l3*.30;
    float dryGrass=smoothstep(.22,.55,meadowTexture+.08*vMix.x);
    vec3 meadowTint=mix(vec3(.91,.97,.94),vec3(1.13,1.04,.83),dryGrass);
    gc*=mix(vec3(1.),meadowTint*mix(.92,1.09,smoothstep(.17,.61,meadowTexture)),1.-desert);
    rockAmt *= 1. - desert; snowAmt *= 1. - desert;
    #include <normal_fragment_maps>
}`;
test('meadow treatment is feathered inside native Valley and zero outside',()=>{
  const w=(dx,dz)=>naturalMeadowWeight(center[0]+dx,center[1]+dz,center);
  assert.equal(w(0,0),1);
  assert.equal(w(1100,1100),1);
  assert.ok(w(1400,0)>.1&&w(1400,0)<.9);
  assert.equal(w(1600,0),0);
  assert.equal(w(1800,0),0);
  assert.equal(w(2600,900),0);
});
test('rotated, continuously warped meadow texture breaks old 13.33m repeat on both axes',()=>{
  const coords=(x,z)=>naturalMeadowCoords(center[0]+x,center[1]+z,center);
  const a=coords(240,-310);
  assert.deepEqual(coords(240,-310),a);
  for(const [x,z] of [[253.333333333,-310],[240,-296.666666667],[337.56097561,-310],[240,-212.43902439]]){
    const b=coords(x,z);
    for(let i=0;i<2;i++){
      const period=(v)=>Math.abs(v-Math.round(v));
      assert.ok(Math.hypot(period(b[i][0]-a[i][0]),period(b[i][1]-a[i][1]))>.035);
    }
  }
  // The actual grass photograph repeats every 4m in the old native UV. The
  // far texture uses the second warped UV at scale 2.7; 4m must not repeat.
  for(const [x,z] of [[244,-310],[240,-306]]){
    const b=coords(x,z)[1],base=a[1];
    const delta=b.map((v,i)=>(v-base[i])*2.7);
    assert.ok(Math.hypot(...delta.map(v=>v-Math.round(v)))>.10);
  }
  const b=coords(240.001,-309.999);
  for(let i=0;i<2;i++)assert.ok(Math.hypot(b[i][0]-a[i][0],b[i][1]-a[i][1])<.001);
});
test('shader patch is opt-in, preserves field hook and does not change rock, snow or normal material',()=>{
  class Vector4{constructor(...v){this.coords=v;}}
  const off={uniforms:{},fragmentShader:source};patchNaturalMeadowShader(off,{center,enabled:false});assert.equal(off.fragmentShader,source);
  const shader={uniforms:{},fragmentShader:source};patchNaturalMeadowShader(shader,{center,enabled:true});
  assert.equal(shader.uniforms.uVrideNaturalMeadowCenter.value[0],center[0]);
  assert.match(shader.fragmentShader,/vrideNaturalMeadowWeight/);
  assert.match(shader.fragmentShader,/gc=mix\(gc,organicGrass,naturalMeadowBlend\*\.82\)/);
  assert.match(shader.fragmentShader,/texture2D\(map,ub\*2\.7\)/);
  assert.match(shader.fragmentShader,/if\(naturalMeadowBlend > 0\.001\)/);
  assert.match(shader.fragmentShader,/meadowTexture=mix\(meadowTexture,naturalMeadowTexture,naturalMeadowBlend\)/);
  assert.ok(shader.fragmentShader.includes('gc *= 0.91 + 0.18 * l3;'));
  assert.ok(shader.fragmentShader.includes('rockAmt *= 1. - desert; snowAmt *= 1. - desert;'));
  assert.ok(shader.fragmentShader.includes('#include <normal_fragment_maps>'));
  patchLandscapeShader(shader,{Vector4},{},[[0,0,1,1],[0,0,1,1],[0,0,1,1]],true);
  assert.match(shader.fragmentShader,/fieldPresence/);
  assert.match(shader.fragmentShader,/vrideNaturalMeadowWeight/);
});

test('current linked world has no authored field parcel inside Valley meadow treatment',()=>{
  const zones=makeLandscapeZones(buildWorldRouteGeometry(WORLD_MAP_GRAPH).segments);
  for(const z of zones){
    for(const dx of [-1600,0,1600])for(const dz of [-1600,0,1600]){
      assert.equal(landscapeZoneWeight(z,center[0]+dx,center[1]+dz),0);
    }
  }
});

test('linked Valley shader remains scoped and exact module is available offline',async()=>{
  const {readFile}=await import('node:fs/promises');
  const [ride,sw]=await Promise.all(['../ride.html','../sw.js'].map(x=>readFile(new URL(x,import.meta.url),'utf8')));
  assert.match(ride,/WORLD_ROUTE&&!XMAS&&nativeValleyTerrain\)patchNaturalMeadowShader/);
  const module=ride.match(/\.\/assets\/natural-meadow-shading\.mjs\?v=\d+/)?.[0];
  assert.ok(module&&sw.includes(module.slice(1)));
});
