import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {WORLD_MAP_GRAPH} from '../assets/world-map-graph.js';
import {buildWorldRouteGeometry} from '../assets/world-route-geometry.js';
import {getPienzaClimbs,getConnectorClimbs,createClimbTracker,rankPersonalClimbAttempts} from '../assets/ride-climb-records.js';
const graph=buildWorldRouteGeometry(WORLD_MAP_GRAPH),ridge=graph.segments.find(s=>s.id==='border-pienza-common-tail'),[c]=getConnectorClimbs(ridge);
test('Poggio is a separately named Cat. 4 provisional virtual climb with real timed bounds and no reverse or Pienza duplicate',()=>{
 assert.deepEqual([c.id,c.name,c.segmentId,c.direction,c.startMeters,c.summitMeters,c.lengthMeters,c.ascentMeters,c.category,c.categoryStatus,c.sourceKind],['poggio-della-toscana','Poggio della Toscana','border-pienza-common-tail','forward',25,1675,1650,124.2,4,'provisional','authored-virtual']);
 assert.ok(c.summitElevationMeters>374&&c.summitElevationMeters<375);assert.match(c.profileKey,/^virtual-connector-v1:poggio-della-toscana:/);
 assert.deepEqual(getConnectorClimbs(ridge,'reverse'),[]);assert.deepEqual(getPienzaClimbs(ridge),[]);
 assert.ok(graph.segments.filter(s=>s.id!=='border-pienza-common-tail').every(s=>getConnectorClimbs(s).length===0));
 const changed={...ridge,elevationProfile:ridge.elevationProfile.map(([d,h],i)=>[d,h+(i===2?.5:0)])};assert.notEqual(c.profileKey,getConnectorClimbs(changed)[0].profileKey);
});
test('contiguous uphill timing interpolates both gates; reverse, skipped gate and interrupted traversal do not create attempts',()=>{
 const t=createClimbTracker([c]);const tick=(d,time,extra={})=>t.tick({progressMeters:d,elapsedSeconds:time,sampleElapsedSeconds:time,direction:'forward',lap:1,segmentId:c.segmentId,...extra});
 assert.equal(tick(0,0).upcoming.distanceMeters,25);assert.equal(tick(20,1).upcoming.distanceMeters,5);const active=tick(40,2).active;assert.equal(active.distanceMeters,15);assert.equal(active.startedElapsed,1.25);
 for(let d=60;d<1675;d+=20)assert.equal(tick(d,d/20).finished,null);
 const result=tick(1680,84).finished;assert.ok(result.complete);assert.equal(result.elapsedSeconds,82.5);assert.equal(result.sampleStartedElapsed,1.25);assert.equal(result.sampleEndedElapsed,83.75);assert.equal(result.profileKey,c.profileKey);assert.equal(tick(1700,85).finished,null);
 t.reset();tick(0,0,{direction:'reverse'});tick(40,2,{direction:'reverse'});for(let d=60;d<=1700;d+=20)assert.equal(tick(d,d/20,{direction:'reverse'}).finished,null);
 t.reset();tick(100,0);assert.equal(tick(160,2).active,null);assert.equal(tick(1680,84).finished,null);
 t.reset();tick(20,0);assert.ok(tick(30,1).active);assert.equal(tick(1680,84).finished,null);
});
test('personal top 3 is profile-specific, includes repeat laps and ignores old/duplicate/partial attempts',()=>{
 const make=(lap,elapsed,overrides={})=>({...c,climbId:c.id,complete:true,lap,elapsedSeconds:elapsed,...overrides});
 const rides=[{id:'a',climbResults:[make(1,80),make(2,76),make(2,76)]},{id:'b',climbResults:[make(1,75),make(2,90),make(3,60,{complete:false})]},{id:'old',climbResults:[make(1,5,{profileKey:'old'})]}];
 assert.deepEqual(rankPersonalClimbAttempts(rides,c.profileKey).map(r=>[r.rideId,r.lap,r.elapsedSeconds]),[['b',1,75],['a',2,76],['a',1,80]]);
});
test('existing HUD category fallback and contextual junction sign support virtual climb; same asset version cached',()=>{
 const page=readFileSync(new URL('../ride.html',import.meta.url),'utf8'),sw=readFileSync(new URL('../sw.js',import.meta.url),'utf8');assert.match(page,/personalWorldClimbIds=new Set\(\['pienza-route','pienza-close','border-pienza-common-tail'\]\)/);assert.match(page,/\.\.\.getConnectorClimbs\(item\)/);
 assert.match(page,/getConnectorClimbs\(segment,segment\.to===junctionId\?'reverse':'forward'\)/);assert.match(page,/worldRouteSignShield\(segment \|\| \{\},junction.id\)/);assert.ok(page.includes('ride-climb-records.js?v=17')&&sw.includes('ride-climb-records.js?v=17'));
});
