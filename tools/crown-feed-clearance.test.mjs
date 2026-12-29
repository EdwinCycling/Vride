import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {sampleFeedEdge} from '../assets/feed-edge.mjs';
import {findNearbyBidonSpot} from '../assets/ride-roadside-life.js';

import {WORLD_MAP_GRAPH} from '../assets/world-map-graph.js';
import {WORLD_CIRCUITS,compileWorldCircuit} from '../assets/world-circuits.js';

const CROWN='scenicloop-crown-water-bridge';
const owner=WORLD_MAP_GRAPH.segments.find(e=>e.id===CROWN);
const LENGTH=owner.lengthMeters,TOTAL=compileWorldCircuit(WORLD_MAP_GRAPH,WORLD_CIRCUITS.find(c=>c.id==='scenicpair-crown-bridge')).distanceMeters;
const ACTUAL_REVERSE_SHOT=11040.193409343956, CANONICAL=TOTAL-ACTUAL_REVERSE_SHOT;
const ref=(id,m,direction=1)=>({id,ratio:m/LENGTH,direction});
const surface={sample(r,lane){return {id:r.id,segmentProgressMeters:r.ratio*LENGTH,segmentLengthMeters:LENGTH,canonicalDirection:r.direction,x:r.ratio*LENGTH,z:lane*r.direction,y:17.7111665601397,tx:r.direction,tz:0,kind:'connector',laneAvailable:3.5-Math.abs(lane),lane};},heightAt(c,x,z){return Math.abs(z)<=3.5?c.y:undefined;}};
const ground=()=>17.65,pavementAt=(x,z)=>Math.abs(z)<=3.5;
const feed=(m,direction,side,id=CROWN)=>sampleFeedEdge(surface,ref(id,m,direction),side*3.2,ground,{pavementAt});

test('Crown R frame 11040.19 is on the canonical protected bridge span; both travel directions and sides reject the feeder',()=>{
 assert.equal(owner.kind,'connector');assert.equal(owner.scenicBridge,true);
 assert.equal(LENGTH,9040.233084347308);assert.equal(TOTAL,20026.442066506734);
 assert.ok(Math.abs(CANONICAL-8986.248657162778)<.00001);
 const source=readFileSync(new URL('../assets/scenic-loop-scenery.mjs',import.meta.url),'utf8');
 // The renderer owns the rail interval, with the same offsets in both directions.
 assert.ok(source.includes('const end=edge.scenicOverpass?.to??total-36')&&source.includes('edge.scenicOverpass?.from??36'));
 assert.ok(source.includes('edge.azureSupportedBridge||edge.crownSupportedBridge)?3.65:3.8'));
 assert.ok(CANONICAL>36&&CANONICAL<LENGTH-36);
 for(const direction of [-1,1])for(const side of [-1,1]){
  assert.equal(feed(CANONICAL,direction,side),null);
  for(const m of [35,36,100,LENGTH/2,LENGTH-36,LENGTH-35])assert.equal(feed(m,direction,side),null,`guarded station ${m}`);
 }
});

test('Crown clear shoreline still serves the bidon; adjacent normal connector unaffected; relocation reuses existing scan',()=>{
 for(const direction of [-1,1])for(const side of [-1,1]){
  for(const m of [12,34,LENGTH-34,LENGTH-12]){
   const f=feed(m,direction,side);assert.ok(f);assert.equal(f.laneAvailable,0);assert(f.feedBodyOutside&&Math.abs(f.z)>3.99&&Math.abs(f.z)<4.09);assert(f.feedBodyClearance>=.12);
  }
  assert.ok(feed(CANONICAL,direction,side,'scenicloop-crown-2'));
  assert.ok(feed(CANONICAL,direction,side,'scenicloop-azure-water-bridge'));
  assert.equal(sampleFeedEdge(surface,ref('scenicloop-crown-2',CANONICAL,direction),side*3.2,()=>16.818,{pavementAt}),null); // no safe reach across a high embankment
  const pick=s=>feed(s,direction,side);
  const moved=findNearbyBidonSpot(53,LENGTH,pick);
  assert.ok(moved&&moved.at<35&&moved.at>=12);
  assert.equal(findNearbyBidonSpot(LENGTH/2,LENGTH,pick),null);
 }
});
