import test from 'node:test';
import assert from 'node:assert/strict';
import { createPolylineSampler, worldRoadStep, worldAltitudeScenery, worldSceneryProfile } from '../assets/world-scenery.js';
import { WORLD_MAP_GRAPH } from '../assets/world-map-graph.js';
import { buildWorldRouteGeometry } from '../assets/world-route-geometry.js';

test('world road meshes use a denser road sampling than the original four metres', () => {
  assert.ok(worldRoadStep('connector') <= 2);
  assert.ok(worldRoadStep('trail') <= 1.25);
});
test('polyline sampler follows actual distance and handles degenerate points and endpoints', () => {
  const sample=createPolylineSampler([[0,0],[0,0],[3,0],[3,4]]);
  assert.deepEqual(sample(0),[0,0]); assert.deepEqual(sample(3/7),[3,0]); assert.deepEqual(sample(1),[3,4]);
  const middle=sample(.5); assert.ok(Math.abs(middle[0]-3)<1e-9 && Math.abs(middle[1]-.5)<1e-9);
});
test('world altitude creates a gradual transition from woodland to rock and snow', () => {
  const low=worldAltitudeScenery(100), middle=worldAltitudeScenery(650), high=worldAltitudeScenery(1250);
  assert.ok(low.treeDensity > middle.treeDensity && middle.treeDensity > high.treeDensity);
  assert.ok(high.snow > middle.snow && middle.snow >= low.snow);
  assert.ok(high.rock > low.rock);
});
test('every rideable world segment receives a bounded scenery profile', () => {
  const graph=buildWorldRouteGeometry(WORLD_MAP_GRAPH);
  const segments=graph.segments.filter(segment=>!segment.logicalOnly);
  assert.ok(segments.length>=30);
  for(const segment of segments){
    const profile=worldSceneryProfile(segment);
    assert.ok(profile.biome,`${segment.id} biome`);
    assert.ok(profile.sampleStep>0,`${segment.id} sample step`);
    for(const key of ['shrubChance','rockChance','flowerChance']) assert.ok(profile[key]>=0&&profile[key]<=1,`${segment.id} ${key}`);
    for(const key of ['shrubColor','rockColor','flowerColor']) assert.equal(profile[key].length,3,`${segment.id} ${key}`);
    assert.ok([...profile.shrubColor,...profile.rockColor,...profile.flowerColor].every(value=>value>=0&&value<=1),`${segment.id} colors`);
  }
});
test('coast, city, agricultural, Tuscan, canyon and alpine routes use distinct roadside art direction', () => {
  const graph=buildWorldRouteGeometry(WORLD_MAP_GRAPH), byId=new Map(graph.segments.map(segment=>[segment.id,worldSceneryProfile(segment)]));
  assert.equal(byId.get('coast-west').biome,'coastal');
  assert.equal(byId.get('windy-canyon').biome,'canyon');
  assert.equal(byId.get('leuven-city-route').biome,'urban');
  assert.equal(byId.get('tuesday-flanders-route').biome,'flanders');
  assert.equal(byId.get('tuesday-border-route').biome,'borderlands');
  assert.equal(byId.get('pienza-route').biome,'tuscan');
  assert.equal(byId.get('stelvio-ai-climb').biome,'alpine');
  assert.equal(byId.get('stelvio-valley-return').biome,'alpine');
  assert.ok(byId.get('stelvio-valley-return').sampleStep>byId.get('stelvio-ai-climb').sampleStep);
  assert.ok(byId.get('stelvio-ai-climb').roadsideTreeLine);
  assert.equal(byId.get('stelvio-valley-return').roadsideTreeLine,false);
  assert.equal(byId.get('alpine-fork-to-track').biome,'foothills');
  assert.equal(byId.get('sahara-dunes').biome,'sand');
  assert.ok(byId.get('tuesday-flanders-route').flowerChance>byId.get('leuven-city-route').flowerChance);
  assert.ok(byId.get('windy-canyon').rockChance>byId.get('coast-west').rockChance);
  assert.ok(byId.get('tuesday-flanders-route').sampleStep<byId.get('coast-west').sampleStep);
});
