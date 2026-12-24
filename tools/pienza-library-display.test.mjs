import test from 'node:test';import assert from 'node:assert/strict';
import {WORLD_MAP_GRAPH} from '../assets/world-map-graph.js';
import {WORLD_CIRCUITS,compileWorldCircuit} from '../assets/world-circuits.js';
import {summarizeWorldCircuit} from '../assets/world-route-comparison.js';
import {worldLibraryRoutes} from '../assets/route-library-data.mjs';
test('Pienza forward and reverse cards use the exact directional climb records, in ride order',()=>{
 const rows=worldLibraryRoutes({graph:WORLD_MAP_GRAPH,definitions:WORLD_CIRCUITS.filter(r=>['pienza','pienza-reverse'].includes(r.id)),compile:compileWorldCircuit,summarize:summarizeWorldCircuit});
 for(const r of rows){assert.equal(r.climbs.length,2);assert.ok(r.climbs.every(c=>c.start>=0&&c.end<=r.distanceMeters&&c.end>c.start));assert.ok(r.climbs[0].end<r.climbs[1].start);}
 assert.match(rows.find(r=>r.id==='pienza').climbs[0].name,/La Balza/);assert.match(rows.find(r=>r.id==='pienza').climbs[1].name,/La Rampa/);
 assert.ok(rows.find(r=>r.id==='pienza-reverse').climbs.every(c=>c.name.includes('tegenrichting')));
});
