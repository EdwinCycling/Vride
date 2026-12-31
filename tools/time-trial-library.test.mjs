import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {filterLibraryRoutes} from '../assets/route-library-data.mjs';
import {isTimedWorldTrial,timeTrialGroups,timeTrialRecordFor,formatTimeTrialTime} from '../assets/time-trial-support.mjs';

test('ordinary time trials are timed and mountain rides opt in explicitly',()=>{
  assert.equal(isTimedWorldTrial(null,true),false);
  assert.equal(isTimedWorldTrial({id:'tt-coast'}),true);
  assert.equal(isTimedWorldTrial({id:'tt-mountain',mountainRoute:true}),false);
  assert.equal(isTimedWorldTrial({id:'tt-mountain',mountainRoute:true},true),true);
});

test('time-trial categories and challenges are grouped and filtered without losing short courses',()=>{
  const routes=[
    {id:'flat',type:'time-trial',timeTrialCategory:'flat',distanceMeters:3200},
    {id:'hills',type:'time-trial',timeTrialCategory:'hilly'},
    {id:'mountain',type:'climb',timeTrial:true,timeTrialCategory:'mountain'},
    {id:'challenge',type:'time-trial',timeTrialCategory:'mountain',timeTrialTier:'remco'},
    {id:'ordinary',type:'circuit'}
  ];
  assert.deepEqual(filterLibraryRoutes(routes,{view:'time-trial',trialCategory:'mountain'}),[routes[2],routes[3]]);
  assert.deepEqual(filterLibraryRoutes(routes,{view:'time-trial',trialCategory:'flat'}),[routes[0]]);
  const groups=timeTrialGroups(filterLibraryRoutes(routes,{view:'time-trial'}));
  assert.deepEqual(groups.map(g=>g.key),['flat','hilly','mountain','challenge']);
  assert.deepEqual(groups.flatMap(g=>g.rows),routes.slice(0,4));
});

test('only matching course distances show records and times handle hour rollover',()=>{
  const records=new Map([['tt',{distanceMeters:3200,timeSeconds:123.45}]]);
  assert.equal(timeTrialRecordFor({id:'tt',distanceMeters:3200},records).timeSeconds,123.45);
  assert.equal(timeTrialRecordFor({id:'tt',distanceMeters:3300},records),null);
  assert.equal(timeTrialRecordFor({id:'other',distanceMeters:3200},records),null);
  assert.equal(formatTimeTrialTime(123.45),'02:03.45');
  assert.equal(formatTimeTrialTime(3599.999),'1:00:00.00');
  assert.equal(formatTimeTrialTime(NaN),'—');
});

test('ride mode carries the timed choice through navigation, HUD, finish and saved results',()=>{
  const ride=readFileSync(new URL('../ride.html',import.meta.url),'utf8');
  const library=readFileSync(new URL('../assets/route-library.mjs',import.meta.url),'utf8');
  const sw=readFileSync(new URL('../sw.js',import.meta.url),'utf8');
  assert.match(library,/data-rl-view="time-trial"/);
  assert.match(library,/data-rl-action="start-trial"/);
  assert.match(ride,/worldTrialTimed = isTimedWorldTrial\(trial/);
  assert.match(ride,/p\.get\('timed'\)==='1'/);
  assert.match(ride,/if \(worldTrialTimed\) activity\.timeTrial/);
  assert.match(ride,/if \(worldTrialTimed\) \{/);
  assert.match(ride,/if\(worldTrialTimed\)window\.vrideCompleteTimeTrial/);
  assert.match(ride,/trial\.status = finished \? 'finished' : 'incomplete'/);
  assert.ok(sw.includes('/assets/time-trial-support.mjs?v=2'));
});
