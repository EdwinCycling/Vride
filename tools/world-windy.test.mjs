import test from 'node:test';import assert from 'node:assert/strict';
import {windyCanyonWind} from '../assets/world-windy.js';
import {WORLD_MAP_GRAPH} from '../assets/world-map-graph.js';
import {buildWorldRouteGeometry,routePolylineLength} from '../assets/world-route-geometry.js';
import {WORLD_CIRCUITS,compileWorldCircuit} from '../assets/world-circuits.js';
test('windy canyon maintains Bft 4–7 headwind with slight crosswinds',()=>{for(let m=0;m<=10000;m+=25){let w=windyCanyonWind(m);assert.ok(w.beaufort>=4&&w.beaufort<=7);assert.ok(w.along>0);assert.ok(Math.abs(w.across/w.along)<.3);}});
test('Windy Ride is a closed circuit with a ten kilometre canyon and gentle gradients',()=>{let g=buildWorldRouteGeometry(WORLD_MAP_GRAPH);let e=g.segments.find(s=>s.id==='windy-canyon'),r=compileWorldCircuit(g,WORLD_CIRCUITS.find(x=>x.id==='windy-ride'));assert.equal(e.lengthMeters,10000);assert.ok(Math.abs(routePolylineLength(e.mapPoints)/10000-1)<.03);assert.ok(r.distanceMeters>10000);for(let i=1;i<e.elevationProfile.length;i++){let a=e.elevationProfile[i-1],b=e.elevationProfile[i];assert.ok(Math.abs((b[1]-a[1])/(b[0]-a[0]))<=.02);}});
