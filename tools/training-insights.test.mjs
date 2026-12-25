import test from 'node:test';
import assert from 'node:assert/strict';
import {buildTrainingInsights,insightRange} from '../assets/training-insights-model.mjs';
import {createTrainingInsightDetailsLoader,createTrainingInsightsSource,stravaInsightActivity,nativeInsightActivity} from '../assets/training-insights-details.mjs';
import {nextDay} from '../assets/analytics-summary.mjs';

const ftp=[{effectiveAt:'2025-01-01T00:00:00.000Z',watts:200}];
const row=(day,id='strava-export-1',extra={})=>({id,day,startedAt:day+'T12:00:00.000Z',type:'outdoor',source:'strava-api',routeName:id,
 distanceMeters:20000,movingSeconds:3600,elapsedSeconds:3600,ascentMeters:100,weightedAveragePower:200,averagePower:180,...extra});
const options={asOfDay:'2026-12-25',scope:{start:'2026-01-01',end:'2026-12-26'},range:'custom',customStart:'2026-12-02',customEnd:'2026-12-03',ftpTimeline:ftp,archiveComplete:true};

test('calendar ranges are inclusive, clamped to the shared scope and compare equal days',()=>{
 assert.deepEqual(insightRange(options),{start:'2026-12-02',end:'2026-12-03',previousStart:'2026-11-30',previousEnd:'2026-12-01'});
 assert.equal(insightRange({asOfDay:'2024-03-01',range:'7d'}).start,'2024-02-24');
 assert.equal(insightRange({asOfDay:'2026-12-25',range:'12w',scope:{start:'2026-12-01',end:'2026-12-26'}}).start,'2026-12-01');
 assert.throws(()=>insightRange({asOfDay:'2026-02-30',range:'7d'}));
 assert.throws(()=>insightRange({...options,customStart:'2026-12-05'}));
});

test('progress and weekly load respect partial-week dates, ride types and missing values',()=>{
 const rows=[row('2026-11-30','a'),row('2026-12-02','b'),row('2026-12-03','c'),row('2026-12-03','d',{type:'indoor',distanceMeters:null})];
 const v=buildTrainingInsights({...options,rows,types:['outdoor']});
 assert.equal(v.progress.total,40000);assert.equal(v.progress.previousTotal,20000);assert.equal(v.progress.changePercent,100);
 assert.equal(v.progress.previousPoints.reduce((n,p)=>n+(p.value??0),0),20000);
 assert.equal(v.load.current,200);assert.equal(v.load.weeks[0].start,'2026-12-02');assert.equal(v.load.weeks[0].rideCount,2);
 const missing=buildTrainingInsights({...options,rows,types:['indoor']});
 assert.equal(missing.progress.total,null);assert.equal(missing.progress.changePercent,null);
 const partial=buildTrainingInsights({...options,rows,archiveComplete:false});
 assert.equal(partial.load.current,null);assert.equal(partial.balance.availableDays,0);assert.equal(partial.progress.changePercent,null);
});

test('load uses effective FTP, excludes native summary targets, and requires historical reference weeks',()=>{
 const rows=[row('2026-12-02','a',{source:'native',type:'vride'}),row('2026-12-03','b')];
 let v=buildTrainingInsights({...options,rows});assert.equal(v.load.current,null);assert.equal(v.load.weeks[0].knownLoad,100);assert.equal(v.load.range,null);
 const timeline=[...ftp,{effectiveAt:'2026-12-03T00:00:00.000Z',watts:400}];
 v=buildTrainingInsights({...options,rows,ftpTimeline:timeline,types:['outdoor']});assert.equal(v.load.current,25);
 const history=Array.from({length:13},(_,i)=>row(nextDay('2026-12-02',-7*i),'w'+i));
 v=buildTrainingInsights({...options,rows:history});assert.ok(v.load.referenceWeeks>=4);assert.ok(v.load.range);
});

test('relative effort and power load remain separate scales',()=>{
 const rows=[row('2026-12-02','a',{sufferScore:42}),row('2026-12-03','b',{sufferScore:58})];
 const auto=buildTrainingInsights({...options,rows});assert.equal(auto.load.basis,'relative');assert.equal(auto.load.current,100);
 const power=buildTrainingInsights({...options,rows,loadMode:'power'});assert.equal(power.load.basis,'power');assert.equal(power.load.current,200);
 const missing=buildTrainingInsights({...options,rows:[rows[0],{...rows[1],sufferScore:null}],loadMode:'relative'});
 assert.equal(missing.load.current,null);assert.equal(missing.load.weeks[0].knownLoad,42);assert.equal(missing.balance.basis,'relative');
});

test('weekly ranges compare the same weekdays using only earlier complete weeks',()=>{
 const day='2026-03-04',rows=[row(day,'current',{sufferScore:25}),row('2026-03-06','fri',{sufferScore:5})];
 for(let i=1;i<=4;i++){
  rows.push(row(nextDay(day,-7*i),'wed'+i,{sufferScore:i*10}));
  rows.push(row(nextDay(day,-7*i-2),'mon'+i,{sufferScore:1000}));
 }
 rows.push(row('2026-03-07','future',{sufferScore:9999}));
 const opts={asOfDay:'2026-03-06',range:'custom',customStart:day,customEnd:'2026-03-06',rows,loadMode:'relative',archiveComplete:true};
 const w=buildTrainingInsights(opts).load.weeks[0];
 assert.equal(w.load,30);assert.equal(w.referenceWeeks,4);assert.deepEqual(w.reference,{low:17.5,high:32.5});assert.equal(w.status,'within');
 rows.push(row(nextDay(day,-21),'missing',{sufferScore:null}));
 const broken=buildTrainingInsights(opts).load.weeks[0];assert.equal(broken.referenceWeeks,3);assert.equal(broken.reference,null);
});

test('zone history groups calendar periods without turning missing time into measured time',()=>{
 const rows=[row('2026-12-02','a'),row('2026-12-08','b'),row('2026-12-09','unloaded')];
 const activities=[{id:'a',day:'2026-12-02',activity:{activeDurationSeconds:3600,zoneBasis:'stream-interval-estimate',
  powerSamples:[{value:100,seconds:60},{value:170,seconds:120},{value:250,seconds:180}],
  heartRateSamples:[{value:110,seconds:30},{value:150,seconds:60},{value:180,seconds:90}]}}];
 const opts={asOfDay:'2026-12-10',range:'custom',customStart:'2026-12-02',customEnd:'2026-12-10',rows,activities,ftpTimeline:ftp,maxHeartRate:200,archiveComplete:true};
 const weekly=buildTrainingInsights({...opts,zoneGrouping:'week'}).zoneHistory;
 assert.equal(weekly.grouping,'week');assert.deepEqual(weekly.periods.map(p=>[p.start,p.end]),[['2026-12-02','2026-12-06'],['2026-12-07','2026-12-10']]);
 assert.deepEqual(weekly.periods[0].power.seconds,[60,120,180]);assert.equal(weekly.periods[0].power.unknownSeconds,3240);
 assert.deepEqual(weekly.periods[0].heart.seconds,[30,60,90]);assert.equal(weekly.periods[0].heart.estimated,true);
 assert.equal(weekly.periods[1].power.measuredSeconds,0);assert.equal(weekly.periods[1].power.unknownSeconds,7200);
 const monthly=buildTrainingInsights({...opts,zoneGrouping:'month'}).zoneHistory;
 assert.equal(monthly.periods.length,1);assert.equal(monthly.periods[0].power.measuredSeconds,360);
 assert.throws(()=>buildTrainingInsights({...opts,zoneGrouping:'day'}));
});

test('power comparison windows stay inside the selected dates',()=>{
 const rows=[row('2026-10-01','old'),row('2026-11-25','middle'),row('2026-12-20','recent')];
 const activities=rows.map((r,i)=>({id:r.id,day:r.day,activity:{powerEfforts:[{durationSeconds:60,watts:300-i*20}]}}));
 const opts={rows,activities,asOfDay:'2026-12-25',range:'custom',customStart:'2026-09-01',customEnd:'2026-12-25',archiveComplete:true};
 const four=buildTrainingInsights({...opts,profileWeeks:4}).profile.points.find(p=>p.seconds===60);
 const twelve=buildTrainingInsights({...opts,profileWeeks:12}).profile.points.find(p=>p.seconds===60);
 assert.equal(four.all,300);assert.equal(four.recent,260);assert.equal(twelve.recent,280);
 const custom=buildTrainingInsights({...opts,profileStart:'2026-11-01',profileEnd:'2026-11-30'}).profile;
 assert.equal(custom.points.find(p=>p.seconds===60).recent,280);
 assert.throws(()=>buildTrainingInsights({...opts,profileStart:'2026-12-20',profileEnd:'2026-11-01'}));
});

test('balance needs a warm-up and restarts after missing loads',()=>{
 const rows=Array.from({length:100},(_,i)=>row(nextDay('2026-09-17',i),'r'+i));
 const v=buildTrainingInsights({rows,asOfDay:'2026-12-25',range:'12w',ftpTimeline:ftp,archiveComplete:true});
 assert.ok(v.balance.availableDays>0);assert.ok(v.balance.latest.fitness>0);assert.ok(v.balance.latest.fatigue>v.balance.latest.fitness);
 rows.push(row('2026-12-24','missing',{weightedAveragePower:null,averagePower:null}));
 const broken=buildTrainingInsights({rows,asOfDay:'2026-12-25',range:'12w',ftpTimeline:ftp,archiveComplete:true});
 assert.equal(broken.balance.latest.fitness,null);
 assert.equal(buildTrainingInsights({rows:[],asOfDay:'2026-12-25',range:'12w',archiveComplete:true}).balance.availableDays,0);
});

test('balance indications use prior-day fitness and remain unknown without a baseline',()=>{
 const makeRows=score=>Array.from({length:110},(_,i)=>row(nextDay('2026-09-07',i),'r'+i,{sufferScore:score(i)}));
 const run=rows=>buildTrainingInsights({rows,asOfDay:'2026-12-25',range:'7d',archiveComplete:true,loadMode:'relative'}).balance.latest;
 assert.equal(run(makeRows(()=>50)).status,'balanced');
 assert.equal(run(makeRows(i=>i>95?500:50)).status,'highAcute');
 const rested=run(makeRows(()=>50).filter(r=>r.day<'2026-12-10'));
 assert.equal(rested.status,'detraining');assert.ok(rested.formRatio>.6);
 assert.equal(run([]).status,'unknown');
});

test('zones include unloaded time, use per-ride FTP and retain separate profile ride IDs',()=>{
 const rows=[row('2026-12-02','older'),row('2026-12-03','new'),row('2026-12-03','unloaded')];
 const activities=[{id:'older',day:'2026-12-02',activity:{activeDurationSeconds:3600,heartRateSamples:[{value:120,seconds:60}],powerSamples:[{value:100,seconds:60}],powerEfforts:[{durationSeconds:60,watts:300}]}},
  {id:'new',day:'2026-12-03',activity:{activeDurationSeconds:3600,zoneBasis:'stream-interval-estimate',heartRateSamples:[{value:160,seconds:60}],powerSamples:[{value:220,seconds:60}],powerEfforts:[{durationSeconds:60,watts:250}]}}];
 const v=buildTrainingInsights({...options,rows,activities,maxHeartRate:200});
 assert.equal(v.zones.heartRate.measuredSeconds,120);assert.equal(v.zones.heartRate.unknownSeconds,10800-120);
 assert.equal(v.zones.heartRate.unloadedRideCount,1);assert.equal(v.zones.heartRate.estimated,true);
 assert.equal(v.zones.heartRate.bands[1].seconds,60);assert.equal(v.zones.heartRate.bands[3].seconds,60);
 assert.equal(v.zones.power.measuredSeconds,120);const p=v.profile.points.find(p=>p.seconds===60);assert.equal(p.all,300);assert.equal(p.rideId,'older');assert.ok(p.recentRideId);
 const noFtp=buildTrainingInsights({...options,rows,activities,ftpTimeline:[]});assert.equal(noFtp.zones.power.measuredSeconds,0);assert.equal(noFtp.zones.heartRate,null);
});

function responseFor(r){return {activity:{...r,source:'strava-api',stravaActivityId:r.id.slice(14)},streams:{time:[0,10,20,30],distance:[0,333,666,1000],heartrate:[140,150,160,170],watts:[200,200,200,200]}};}
const streamRow=id=>row('2026-12-03',`strava-export-${id}`,{distanceMeters:1000,movingSeconds:30,elapsedSeconds:30});
test('stream conversion bounds zone time, validates identity, and calculates continuous efforts',()=>{
 const r=streamRow(1),a=stravaInsightActivity(r,responseFor(r));
 assert.equal(a.zoneBasis,'stream-interval-estimate');assert.equal(a.heartRateSamples.reduce((s,x)=>s+x.seconds,0),30);
 assert.equal(a.powerEfforts.find(e=>e.durationSeconds===15).watts,200);
 assert.throws(()=>stravaInsightActivity(r,responseFor(streamRow(2))));
});

test('native evidence is validated before sensor observations are used',()=>{
 const r=row('2026-12-03','ride-1234567890123',{type:'vride',source:'native'});
 const e={schemaVersion:2,method:'vride-measured-observed-second-v2',startedAt:r.startedAt,finalized:true,elapsedMs:60000,activeSpansMs:[[0,60000]],observations:[],sensors:{heartRate:[[0,500,140,1]],cadence:[]}};
 assert.deepEqual(nativeInsightActivity(e,r).heartRateSamples,[{value:140,seconds:1}]);
 assert.throws(()=>nativeInsightActivity({...e,sensors:{heartRate:[[0,500,999,1]],cadence:[]}},r));
});

test('detail batches continue past missing rides, reuse cache and stop on rate limit or owner change',async()=>{
 let owner='one',calls=0,limited=false;
 const loader=createTrainingInsightDetailsLoader({getOwner:()=>owner,wait:async()=>{},requestStravaStreams:async(id)=>{
  calls++;if(limited)return {status:429,retryAt:12345};if(id==='2')return {ok:false,status:404};const r=streamRow(id);return {ok:true,status:200,data:responseFor(r)};
 }});
 const rows=Array.from({length:27},(_,i)=>streamRow(i+1)),args={rows,startDay:'2026-12-01',endDay:'2026-12-25',types:['outdoor']};
 const a=await loader.load(args);assert.equal(a.completed,25);assert.equal(a.failed,1);
 const b=await loader.load(args);assert.equal(b.completed,27);assert.equal(calls,27);assert.equal(b.activities.length,26);
 loader.reset();limited=true;const c=await loader.load(args);assert.equal(c.rateLimited,true);assert.equal(c.completed,0);
 owner='two';const d=await loader.load({...args,rows:[]});assert.equal(d.total,0);
 const controller=new AbortController();controller.abort();await assert.rejects(loader.load({...args,signal:controller.signal}));
});

test('snapshot marks incomplete archives and clears owner-scoped data on account changes',async()=>{
 let owner='one',loads=0;
 const raw={id:'strava-export-1',source:'strava-api',rideType:'outdoor',startedAt:'2026-12-03T12:00:00Z',distanceMeters:1000,movingSeconds:30,elapsedSeconds:30};
 const source=createTrainingInsightsSource({getOwner:()=>owner,getRides:()=>[raw],discoverYears:async()=>[2026],loadYears:async()=>{loads++;throw Error('offline');},loadFtp:async()=>ftp,now:()=>new Date('2026-12-25T12:00:00Z')});
 const a=await source.getSnapshot();assert.equal(a.archiveComplete,false);assert.equal(a.rows.length,1);assert.equal(a.ftpTimeline.length,1);
 assert.equal(await source.getSnapshot(),a);owner='two';const b=await source.getSnapshot();assert.notEqual(b,a);assert.equal(loads,2);
});

test('background loading requires a browser opt-in and current Strava permission',async()=>{
 let owner='one',allowed=true;const stored=new Map();
 const raw={id:'strava-export-1',source:'strava-api',rideType:'outdoor',startedAt:'2026-12-03T12:00:00Z',distanceMeters:1000,movingSeconds:30};
 const source=createTrainingInsightsSource({getOwner:()=>owner,getRides:()=>[raw],discoverYears:async()=>[2026],loadYears:async()=>[],
  requestStravaStreams:async()=>{},canAutoLoadDetails:async()=>allowed,preferenceStorage:{getItem:k=>stored.get(k),setItem:(k,v)=>stored.set(k,v)},now:()=>new Date('2026-12-25T12:00:00Z')});
 const range={startDay:'2026-12-01',endDay:'2026-12-25',types:['outdoor']};
 assert.equal(await source.canAutoLoad(range),false);assert.equal(source.setAutoLoad(true),true);assert.equal(await source.canAutoLoad(range),true);
 allowed=false;assert.equal(await source.canAutoLoad(range),false);allowed=true;
 owner='two';assert.equal(await source.canAutoLoad(range),false);owner='one';assert.equal(await source.canAutoLoad(range),true);
 source.setAutoLoad(false);source.reset();assert.equal(await source.canAutoLoad(range),false);
 const abort=new AbortController();abort.abort();await assert.rejects(source.canAutoLoad({...range,signal:abort.signal}));
});
