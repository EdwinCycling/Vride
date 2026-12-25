import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {windRouteSummary} from '../assets/world-windy.js';
import {WORLD_CIRCUITS,compileWorldCircuit} from '../assets/world-circuits.js';
import {WORLD_MAP_GRAPH} from '../assets/world-map-graph.js';
const by=id=>WORLD_CIRCUITS.find(c=>c.id===id);
test('selected canyon summary is honest with global Off and 1Bft, on raw and compiled plans',()=>{
 for(const id of ['windy-ride','windy-greenfell'])for(const plan of [by(id),compileWorldCircuit(WORLD_MAP_GRAPH,by(id))]){
  assert.match(windRouteSummary({itinerary:plan,globalText:'0 Bft',language:'nl'}),/Windkloof: vast 4.7 Bft tegenwind.+Elders: 0 Bft/);
  assert.match(windRouteSummary({itinerary:plan,globalText:'1 Bft Noord',language:'nl'}),/Elders: 1 Bft Noord/);
 }
 assert.equal(windRouteSummary({itinerary:by('track-one'),globalText:'0 Bft',language:'nl'}),'0 Bft');
 assert.match(windRouteSummary({itinerary:{legs:[{edgeId:'windy-canyon',reverse:true}]},globalText:'0 Bft',language:'en'}),/Fixed canyon headwind: 4.7 Bft/);
 assert.doesNotMatch(windRouteSummary({itinerary:{legs:[{edgeId:'windy-canyon'}]},globalText:'0 Bft',language:'en'}),/Elsewhere/);
 assert.match(windRouteSummary({free:true,globalText:'0 Bft',language:'nl'}),/0 Bft.+Bij Windkloof: vast 4.7 Bft tegenwind/);
 assert.match(windRouteSummary({itinerary:{edges:['-windy-canyon','bay-to-coast-start']},globalText:'0 Bft',language:'de'}),/Schlucht: fester Gegenwind.+Sonst: 0 Bft/);
});
test('actual warmup and the indoor summary use selected itinerary, not only current global setting',()=>{
 const html=readFileSync(new URL('../ride.html',import.meta.url),'utf8');
 assert.match(html,/windRouteSummary\(\{itinerary:WORLD_ROUTE\?selectedWorldItinerary\(\):null,/);
 assert.match(html,/windRouteSummary\(\{itinerary:selectedRoute==='world'\?WORLD_CIRCUITS\.find/);
});
