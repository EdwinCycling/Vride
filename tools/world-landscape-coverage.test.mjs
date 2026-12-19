import test from 'node:test';
import assert from 'node:assert/strict';
import { WORLD_CIRCUITS } from '../assets/world-circuits.js';
import { WORLD_TIME_TRIALS } from '../assets/world-time-trials.js';
import { WORLD_MAP_GRAPH } from '../assets/world-map-graph.js';
import { landscapeCoverage } from './world-landscape-coverage.mjs';
test('every selectable world circuit and time trial receives visual waypoints',()=>{
 const {routes,trials,missing,starts}=landscapeCoverage(),courses=[...routes,...trials];
 assert.deepEqual(routes.map(r=>r.id),WORLD_CIRCUITS.map(c=>c.id));
 assert.deepEqual(trials.map(r=>r.id),WORLD_TIME_TRIALS.map(c=>c.id));
 assert.equal(new Set(courses.map(c=>c.id)).size,courses.length);
 assert.ok(courses.every(c=>c.probes.length&&c.km>0&&c.probes.every((p,i)=>Number.isFinite(p.elevation)&&p.routeMeters>0&&(!i||p.routeMeters>c.probes[i-1].routeMeters))));
 assert.deepEqual(new Set([...courses.flatMap(c=>c.probes.map(p=>p.edge)),...missing.map(e=>e.id)]),new Set(WORLD_MAP_GRAPH.segments.map(s=>s.id)));
 assert.ok(starts.every(Boolean));
});
test('reverse itineraries remain explicit and preserve their own direction',()=>{
 const {routes}=landscapeCoverage();
 const pair=routes.filter(r=>r.id==='pienza'||r.id==='pienza-reverse');
 assert.equal(pair.length,2);
 assert.ok(pair[0].probes.every(p=>!p.reverse));
 assert.ok(pair[1].probes.every(p=>p.reverse));
});
