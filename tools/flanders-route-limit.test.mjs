import test from 'node:test';
import assert from 'node:assert/strict';
import {WORLD_MAP_GRAPH} from '../assets/world-map-graph.js';
import {buildWorldRouteGeometry} from '../assets/world-route-geometry.js';
import {WORLD_TIME_TRIALS,compileWorldTimeTrial,findWorldTimeTrial} from '../assets/world-time-trials.js';
import {FLANDERS_DERIVED_ROUTE_LIMIT,worldMountainTrials} from '../assets/world-mountain-catalogue.mjs';
import {FLANDERS_EDGE} from '../assets/flanders-climbs.mjs';

const edges=new Map(WORLD_MAP_GRAPH.segments.map(e=>[e.id,e]));
const isFlanders=e=>!!e&&(e.id===FLANDERS_EDGE||e.flandersNetwork===true||e.id.startsWith('flanders-net-'));
const touchesFlanders=t=>isFlanders(edges.get(t.mountainSlice?.edgeId))||
  t.edges.some(token=>isFlanders(edges.get(token.replace(/^-/ ,''))));

test('Flemish derived courses are limited across climbs, descents and combinations',()=>{
 const derived=WORLD_TIME_TRIALS.filter(t=>t.mountainRoute&&!t.catalogHidden&&touchesFlanders(t));
 assert.equal(FLANDERS_DERIVED_ROUTE_LIMIT,25);
 assert.ok(derived.length<=FLANDERS_DERIVED_ROUTE_LIMIT);
 assert.ok(derived.some(t=>t.catalogueKind==='climb'));
 assert.ok(derived.some(t=>t.catalogueKind==='descent'));
 const combinations=derived.filter(t=>t.catalogueKind==='combination');
 assert.ok(combinations.length>0);
 assert.ok(combinations.every(t=>t.edges.every(token=>{
  const e=edges.get(token.replace(/^-/ ,''));
  return isFlanders(e)||e?.id==='tuesday-flanders-close';
 })));
 assert.ok(WORLD_TIME_TRIALS.find(t=>t.id==='tt-flanders-classic'));
});

test('adding network paths cannot create uncurated Flemish combinations',()=>{
 const generated=worldMountainTrials(WORLD_MAP_GRAPH,[]);
 assert.equal(generated.filter(t=>t.catalogueKind==='combination'&&touchesFlanders(t)).length,0);
 assert.ok(generated.filter(t=>touchesFlanders(t)).length<=FLANDERS_DERIVED_ROUTE_LIMIT);
});

test('a previously saved Flemish combination resolves on demand without returning to the catalogue',()=>{
 const id='tt-mountain-combo-41u4ad';
 assert.equal(WORLD_TIME_TRIALS.some(t=>t.id===id),false);
 const legacy=findWorldTimeTrial(id);
 assert.equal(legacy?.id,id);
 assert.equal(legacy?.edges.length,22);
 assert.ok(legacy.edges.includes('flanders-net-koppenberg'));
 const compiled=compileWorldTimeTrial(buildWorldRouteGeometry(WORLD_MAP_GRAPH),legacy);
 assert.ok(compiled.distanceMeters>0);
 assert.notEqual(compiled.start,compiled.finishNodeId);
 assert.equal(findWorldTimeTrial('unknown-route'),null);
});
