import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
import {WORLD_CIRCUITS,compileWorldCircuit,canonicalWorldCatalogueId} from '../assets/world-circuits.js';
import {WORLD_MAP_GRAPH} from '../assets/world-map-graph.js';import {worldLibraryRoutes} from '../assets/route-library-data.mjs';import {summarizeWorldCircuit} from '../assets/world-route-comparison.js';import {circuitContinuationIds} from '../assets/world-lap-plan.mjs';
const legacy='four-gpx-grand-tour',primary='total-all',get=id=>WORLD_CIRCUITS.find(x=>x.id===id);
test('exact duplicate grand tour remains directly playable but has only one catalogue card',()=>{
 const a=get(legacy),b=get(primary);assert.equal(a.catalogHidden,true);assert.equal(b.catalogHidden,undefined);assert.equal(a.start,b.start);assert.deepEqual(a.edges,b.edges);
 const x=compileWorldCircuit(WORLD_MAP_GRAPH,a),y=compileWorldCircuit(WORLD_MAP_GRAPH,b);assert.equal(x.distanceMeters,y.distanceMeters);assert.equal(x.ascentMeters,y.ascentMeters);assert.deepEqual(x.legs,y.legs);assert.equal(x.id,legacy);
 const rows=worldLibraryRoutes({graph:WORLD_MAP_GRAPH,definitions:WORLD_CIRCUITS,compile:compileWorldCircuit,summarize:summarizeWorldCircuit});assert.ok(rows.some(x=>x.id===primary));assert.ok(!rows.some(x=>x.id===legacy));
 assert.deepEqual(circuitContinuationIds(WORLD_MAP_GRAPH,WORLD_CIRCUITS,compileWorldCircuit,'leuven-city'),['lowlands-duo',primary,'scenic-leuven-border']);
});
test('catalogue alias selection maps explicitly, not every hidden route to Mountain of Death',()=>{
 assert.equal(canonicalWorldCatalogueId(legacy),primary);assert.equal(canonicalWorldCatalogueId('mountain-of-death-reverse'),'mountain-of-death');assert.equal(canonicalWorldCatalogueId(primary),primary);assert.equal(canonicalWorldCatalogueId('pienza-reverse'),'pienza-reverse');assert.equal(canonicalWorldCatalogueId(null),null);
 const html=readFileSync(new URL('../ride.html',import.meta.url),'utf8');assert.match(html,/worldMapCircuitId=canonicalWorldCatalogueId\(worldMapCircuitId\)/);assert.match(html,/routeLibrary\.open\(canonicalWorldCatalogueId\(preferred\),\{restore:restored,view\}\)/);assert.match(html,/combineRouteId:canonicalWorldCatalogueId\(restore.combineRouteId\)/);assert.match(html,/WORLD_CIRCUITS\.find\(item=>item\.id===chosenRouteId\)/);assert.doesNotMatch(html,/catalogHidden\)worldMapCircuitId='mountain-of-death'/);
});
