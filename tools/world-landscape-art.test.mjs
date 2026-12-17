import test from 'node:test';
import assert from 'node:assert/strict';
import {
  artBiome, landscapeClearance, landscapeZoneWeight, makeLandscapeZones,
  patchLandscapeShader, planLandscapeProps, worldHorizonColor, createFarmTerrain, landscapeStationOrder, landscapeWoodyForm, photoFloraUv, photoFloraFrames
} from '../assets/world-landscape-art.js';

const route = (id, z = 0, length = 20000) => ({ id, kind: 'gpx-route', lengthMeters: length, mapPoints: [[0,z],[5000,z]] });
const f = route('tuesday-flanders-route'), b = route('tuesday-border-route', 900), t = route('pienza-route', 1800);
test('tints Flanders, Borderlands and Tuscany independently and feathers out on far terrain', () => {
  const regions = makeLandscapeZones([f,b,t,{...f,id:'tuesday-flanders-access',kind:'gpx-connector',mapPoints:[[0,0],[9000,9000]]}]);
  assert.deepEqual(regions, [[0,0,5000,0],[0,900,5000,900],[0,1800,5000,1800]]);
  assert.equal(artBiome(f), 'flanders');
  assert.equal(landscapeZoneWeight(regions[0],2500,0),1);
  assert.ok(landscapeZoneWeight(regions[0],2500,410)<1);
  assert.equal(landscapeZoneWeight(regions[0],2500,800),0);
});
test('conservative full-canopy and farm clearance, including a parallel road', () => {
  assert.equal(landscapeClearance({d: 7},3),false);
  assert.equal(landscapeClearance({d: 8.16},3),true);
  const road = (x,z) => ({d: Math.min(Math.abs(z),Math.abs(z-22))});
  const result = planLandscapeProps({segments:[f], nearRoad:road, groundHeight:()=>100, detail:65});
  const rejected = result.filter(p=>road(p.x,p.z).d-p.radius < 5.15);
  assert.equal(rejected.length,0);
  assert.ok(result.some(p=>p.kind==='pollard'));
  assert.ok(result.some(p=>p.kind==='tree'));
  assert.ok(result.some(p=>p.kind==='hedge'));
  assert.ok(result.some(p=>p.kind==='farm'));
});
test('close or very steep ground is never used; multi-biome scenery is deterministic and budgeted', () => {
  const options = {segments:[f,b,t],groundHeight:()=>50,nearRoad:()=>null,detail:0};
  const low = planLandscapeProps(options);
  assert.deepEqual(planLandscapeProps(options), low);
  assert.ok(low.length <= 920);
  assert.deepEqual(new Set(low.map(p=>p.biome)),new Set(['flanders','borderlands','tuscan']));
  assert.deepEqual(planLandscapeProps({...options, groundHeight:(x,z)=>200+x*2+z*2}), []);
  assert.deepEqual(planLandscapeProps({...options, nearRoad:()=>({d:1})}), []);
  assert.ok(planLandscapeProps({...options,detail:100}).length > low.length);
});
test('enables one faded field sample on World Map and leaves original/Christmas shader intact', () => {
  class Vector4 { constructor(...coords) { this.coords=coords; } }
  const THREE={Vector4}, source='    gc *= 0.91 + 0.18 * l3;';
  const shader={ uniforms:{},fragmentShader: source }, off={ uniforms:{},fragmentShader: source };
  patchLandscapeShader(off,THREE,{},makeLandscapeZones([f,b,t]),false);
  assert.equal(off.fragmentShader,source);
  patchLandscapeShader(shader,THREE,{},makeLandscapeZones([f,b,t]),true);
  assert.equal(shader.uniforms.uVrideFieldZones.value.length,3);
  assert.equal(shader.fragmentShader.match(/texture2D\(uVrideFields/g)?.length,1);
  assert.match(shader.fragmentShader,/vTerrainDist < 3250\.0/);
});

test('HDR horizon and invalid samples cannot turn the display fog white',()=>{
  for (const raw of [[19,13,9],[.25,.4,.5],[NaN,-.3,Infinity],[0,0,0]]) {
    const mapped=worldHorizonColor(raw);
    assert.ok(mapped.every(x=>Number.isFinite(x) && x>.05 && x<.45));
  }
});

test('gently rolls Flemish farmland outside the corridor without claiming other landscapes', () => {
  const h = createFarmTerrain([{...f,elevationProfile:[[0,76],[10000,57],[20000,38]]}]);
  const heights = Array.from({length:60},(_,i)=>h.height(i*100,200,12));
  assert.ok(Math.max(...heights)-Math.min(...heights)>20);
  assert.ok(heights.every((y,i)=>!i||Math.abs(y-heights[i-1])<20));
  assert.equal(h.height(-2200,-2400,12),12);
  assert.ok(h.shoreline(1000,30)>1200);
  assert.equal(h.shoreline(-4000,117),117);
});
test('placement budget starts evenly across ride and preserves plants past 75% of the route',()=>{
  const length=f.lengthMeters, samples = landscapeStationOrder(length,76).slice(0,12);
  assert.equal(new Set(samples.map(({section})=>section)).size,12);
  const props=planLandscapeProps({segments:[f],nearRoad:(x,z)=>({d:Math.abs(z)}),groundHeight:()=>100,detail:20});
  assert.equal(new Set(props.map(p=>Math.min(3,Math.floor(4*p.station/length)))).size,4);
  assert.ok(props.some(p=>p.station>length*.86 && Math.abs(p.z)>65));
  assert.ok(props.every(p=>Math.abs(p.z)-p.radius>=5.15));
});

test('woody species have reusable curved branch scaffolds and stay within their placement envelopes',()=>{
  for (const [kind,limit] of [['tree',3.62],['pollard',2.65],['hedge',2.03]]) {
    for(let i=0;i<17;i++) {
      const rig=landscapeWoodyForm(kind,i);
      assert.ok(rig.branches.length>10 && rig.leaves.length>4);
      const farthestWood=Math.max(...rig.branches.flatMap(({a,b,r})=>[a,b].map(p=>Math.hypot(p[0],p[2])+r)));
      const farthestLeaves=Math.max(...rig.leaves.map(({point,scale})=>Math.hypot(point[0],point[2])+Math.max(scale[0],scale[2],.84*Math.hypot(scale[0],scale[2]))));
      assert.ok(Math.max(farthestWood,farthestLeaves)<limit,kind);
    }
  }
});

test('photo atlas trims transparent border and isolates all four root-aligned tiles',()=>{
  const crops=photoFloraFrames;
  assert.ok(crops.every(([l,t,r,b])=>l>=4 && t>=4 && r<=380 && b>=373 && b<=380));
  const rects=crops.map((_,i)=>photoFloraUv(i));
  for (const [i,[x,y,w,h]] of rects.entries()){
    const col=i%2,row=i<2?1:0;
    assert.ok(x>=col/2 && y>=row/2 && x+w<=(col+1)/2 && y+h<=(row+1)/2);
  }
  assert.ok(rects.at(-1)[3] < rects[0][3]*.6);
});
