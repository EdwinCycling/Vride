import {test} from 'node:test';
import assert from 'node:assert/strict';
import {WORLD_MAP_GRAPH} from '../assets/world-map-graph.js';
import {buildWorldRouteGeometry} from '../assets/world-route-geometry.js';
import {compileWorldCircuit, WORLD_CIRCUITS} from '../assets/world-circuits.js';
import {createWorldRouteRuntime} from '../assets/world-route-runtime.js';
const graph=buildWorldRouteGeometry(WORLD_MAP_GRAPH);
function runtime(c,direction='forward'){const p=compileWorldCircuit(graph,c);return createWorldRouteRuntime({graph,startNodeId:p.start,direction,itinerary:p.legs});}
function mirrored(a,b,d){const f=a.sampleAt(d),r=b.sampleAt(b.getState().segmentLengthMeters-d);assert.ok(Math.hypot(f.x-r.x,f.z-r.z,f.elevationMeters-r.elevationMeters)<1e-5,`mirrored map/elevation at ${d}: ${JSON.stringify(f)} vs ${JSON.stringify(r)}`);}
for(const id of ['sahara','pine-mtb','track-one'])test(`planned reverse ${id} obeys itinerary even if global direction is forward; lap repeats reverse`,()=>{
 const c=WORLD_CIRCUITS.find(c=>c.id===id);assert.equal(c.edges.length,1);const f=runtime(c),r=runtime({...c,edges:[`-${c.edges[0]}`]});const len=f.getState().segmentLengthMeters;
 for(const d of [len*.12,len*.38,len*.74]){mirrored(f,r,d);const fs=f.sampleSurfaceAt(d),rs=r.sampleSurfaceAt(len-d);assert.equal(fs.direction,1);assert.equal(rs.direction,-1);assert.ok(Math.abs(fs.ratio-rs.ratio)<1e-8);}
 r.advance(len+len*.12);assert.equal(r.getState().circuitLeg,0);assert.ok(Math.abs(r.getState().progressMeters-len*1.12)<1e-6);assert.ok(Math.abs(r.getState().segmentProgressMeters-len*.12)<.001);assert.equal(r.sampleSurfaceAt(len*1.12).direction,-1);assert.equal(r.sampleSurfaceAt(len*2.12).direction,-1);assert.equal(r.sampleSurfaceAt(len*.12).direction,-1);assert.equal(r.turnAround().type,'turnaround-unavailable');
});
test('multi-edge itinerary can alternate forward and reverse on a self loop then continue with endpoint-oriented roads',()=>{
 const c=WORLD_CIRCUITS.find(c=>c.id==='sahara-coast');const p={...c,edges:[c.edges[0],`-${c.edges[0]}`,...c.edges.slice(1)]};const r=runtime(p),len=r.getState().segmentLengthMeters;
 assert.equal(r.sampleSurfaceAt(20).direction,1);assert.equal(r.sampleSurfaceAt(len+20).direction,-1);r.advance(len+20);assert.equal(r.getState().circuitLeg,1);assert.equal(r.sampleSurfaceAt(len+20).direction,-1);r.advance(len);assert.equal(r.getState().circuitLeg,2);assert.equal(r.getState().segmentId,c.edges[1]);assert.equal(r.sampleSurfaceAt(len*2+20).direction,1);
});
test('global reverse remains backward compatible with forward and reversed self loop itineraries',()=>{
 const c=WORLD_CIRCUITS.find(c=>c.id==='sahara');const p=compileWorldCircuit(graph,c),f=runtime(c);
 for(const plannedReverse of [false,true])for(const direction of ['forward','reverse']){
  const r=runtime({...c,edges:plannedReverse?['-sahara-dunes']:c.edges},direction),reversed=plannedReverse||direction==='reverse';
  assert.equal(r.sampleSurfaceAt(100).direction,reversed?-1:1);
  const len=r.getState().segmentLengthMeters;
  if(reversed)mirrored(f,r,700);else assert.deepEqual(r.sampleAt(700),f.sampleAt(700));
  r.advance(len+100);assert.equal(r.sampleSurfaceAt(len+100).direction,reversed?-1:1);
 }
 const legacy=p.legs.map(({reverse,...l})=>l);const r=createWorldRouteRuntime({graph,startNodeId:p.start,direction:'reverse',itinerary:legacy});assert.equal(r.sampleSurfaceAt(100).direction,-1);
});
