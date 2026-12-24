import test from 'node:test';
import assert from 'node:assert/strict';
import {ROUTE_CREATOR_DEFAULTS,ROUTE_SHAPES,compileRouteCreatorIntent,rankRouteCandidates} from '../assets/outdoor-route-creator.mjs';
const start=[4,52],turn=[4.01,52.02];
const base={start,source:{kind:'new'}};
test('all AskBaro route creator controls represented with original defaults and limits',()=>{
 const i=compileRouteCreatorIntent(base);
 assert.equal(i.filters.distanceKm,50);assert.equal(i.filters.averageSpeedKmh,25);assert.equal(i.filters.avoidFerries,true);assert.equal(i.filters.maximizeElevation,false);
 assert.equal(i.filters.surfacePreference,'paved');assert.equal(i.filters.windStrategy,'headwind_first');assert.equal(i.filters.randomnessInbound,2);assert.equal(i.filters.bendingInbound,0);
 assert.equal(ROUTE_SHAPES.length,12);assert.ok(ROUTE_SHAPES.includes('kerstman'));
 assert.throws(()=>compileRouteCreatorIntent({...base,distanceKm:205}));
 assert.throws(()=>compileRouteCreatorIntent({...base,bendingOutbound:46}));
});
test('custom turnaround and all shape filters validate; only applicable controls included',()=>{
 const i=compileRouteCreatorIntent({...base,windStrategy:'custom',turnaround:turn,shape:'star'});
 assert.equal(i.filters.distanceKm,null);assert.equal(i.filters.shape,'loop');assert.deepEqual(i.turnaround,turn);
 assert.ok(i.ignoredControls.includes('shape'));assert.throws(()=>compileRouteCreatorIntent({...base,windStrategy:'custom'}));
 for(const shape of ROUTE_SHAPES)assert.equal(compileRouteCreatorIntent({...base,shape}).filters.shape,shape);
});
test('previous source identity and original GPS permission explicit; synthetic not outdoor ride',()=>{
 for(const kind of ['ride','gpx','combine']){
   const references=kind==='combine'?[{id:'one',source:'owner-original-file',permission:true,world:'outdoor'},{id:'two',source:'owner-original-file',permission:true,world:'outdoor'}]:[{id:'one',source:'owner-original-file',permission:true,world:'outdoor'}];
   const i=compileRouteCreatorIntent({...base,source:{kind,references}});assert.equal(i.source.kind,kind);
 }
 assert.throws(()=>compileRouteCreatorIntent({...base,source:{kind:'ride',references:[{id:'x',source:'strava-api',permission:true,world:'outdoor'}]}}));
 assert.throws(()=>compileRouteCreatorIntent({...base,source:{kind:'ride',references:[{id:'x',source:'owner-original-file',permission:true,world:'virtual'}]}}));
 assert.throws(()=>compileRouteCreatorIntent({...base,source:{kind:'ride',references:[{id:'x',source:'owner-original-file',permission:false,world:'outdoor'}]}}));
});
const candidate=(id,o={})=>({id,roadVerified:true,closed:true,actualDistanceKm:50,actualAscentMeters:300,hasFerries:false,surface:{pavedPct:95,unpavedPct:5,unknownPct:0},windFirstHalfHeadwindKmh:10,windSecondHalfHeadwindKmh:0,windAverageCrosswindKmh:5,...o});
test('rank real candidates by actual distance/elevation, not shortest proxy; unknowns not qualified',()=>{
 const intent=compileRouteCreatorIntent({...base,maximizeElevation:true});
 const result=rankRouteCandidates(intent,[candidate('a'),candidate('b',{actualAscentMeters:800}),candidate('c',{actualAscentMeters:1000,hasFerries:true}),candidate('d',{actualAscentMeters:2000,roadVerified:false}),candidate('e',{hasFerries:null}),candidate('f',{surface:{pavedPct:80,unpavedPct:0,unknownPct:20}})]);
 assert.equal(result[0].id,'b');assert.equal(result[0].state,'qualified');assert.equal(result.find(x=>x.id==='c').state,'rejected');assert.equal(result.find(x=>x.id==='d').state,'rejected');assert.equal(result.find(x=>x.id==='e').state,'unverified');assert.equal(result.find(x=>x.id==='f').state,'unverified');
});
test('head/tail criteria use actual segment estimates, unknown wind stays unverified',()=>{
 const i=compileRouteCreatorIntent({...base,windStrategy:'tailwind_first'});
 const r=rankRouteCandidates(i,[candidate('a'),candidate('b',{windFirstHalfHeadwindKmh:-10,windSecondHalfHeadwindKmh:10}),candidate('c',{windFirstHalfHeadwindKmh:null})]);
 assert.equal(r[0].id,'b');assert.equal(r.find(x=>x.id==='a').state,'rejected');assert.equal(r.find(x=>x.id==='c').state,'unverified');
});

test('no-preference wind permits a verified route when forecast is unavailable',()=>{
 const i=compileRouteCreatorIntent({...base,windStrategy:'no_preference'});
 const r=rankRouteCandidates(i,[candidate('a',{windFirstHalfHeadwindKmh:null,windSecondHalfHeadwindKmh:null,windAverageCrosswindKmh:null})]);
 assert.equal(r[0].state,'qualified');
});
