import {test} from 'node:test';
import assert from 'node:assert/strict';
import {loadGoals,saveGoals,goalProgress,matchRides,compareRides,powerProfile} from '../assets/analysis-parity-model.mjs';
import {runPowerProfileBatch} from '../assets/analysis-power-profile-loader.mjs';

const goal={id:'goal-1',metric:'distanceMeters',period:'month',target:100000};
const row=(id,day='2026-01-05',extra={})=>({id,day,startedAt:day+'T10:00:00Z',type:'outdoor',source:'vride',
  routeName:'Rondje',distanceMeters:10000,movingSeconds:3600,ascentMeters:100,...extra});
const storage=()=>{const data=new Map();return {getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)};};
function polyline(points){
  let lat=0,lon=0,out='';
  const enc=n=>{let v=n<0?~(n<<1):n<<1,s='';while(v>=32){s+=String.fromCharCode((32|v&31)+63);v>>=5;}return s+String.fromCharCode(v+63);};
  for(const [a,b] of points){const x=Math.round(a*1e5),y=Math.round(b*1e5);out+=enc(x-lat)+enc(y-lon);lat=x;lon=y;}
  return out;
}
test('goals are validated and isolated by account on the device',()=>{
  const s=storage();assert.deepEqual(loadGoals(s,'alice'),[]);
  saveGoals(s,'alice',[goal]);assert.deepEqual(loadGoals(s,'alice'),[goal]);assert.deepEqual(loadGoals(s,'bob'),[]);
  assert.throws(()=>saveGoals(s,'alice',[goal,goal]));assert.throws(()=>saveGoals(s,'alice',[{...goal,target:NaN}]));
  assert.throws(()=>saveGoals(s,'alice',[{...goal,metric:'rides',target:1.5}]));
  assert.throws(()=>loadGoals(s,''));assert.throws(()=>saveGoals({setItem(){throw Error('quota');}},'alice',[goal]),/quota/);
  s.setItem('vride-analysis-goals-v1:alice','{');assert.throws(()=>loadGoals(s,'alice'));
});
test('calendar goals respect timezone day keys, scope, missing measurements and partial archives',()=>{
  const rows=[row('a','2026-01-01'),row('b','2026-01-15',{distanceMeters:null}),row('c','2026-02-01')];
  const p=goalProgress(goal,rows,{start:'2026-01-01',end:'2026-02-01',asOfDay:'2026-01-20'});
  assert.deepEqual([p.start,p.end,p.through,p.value,p.measuredCount,p.rideCount,p.complete,p.percent],
    ['2026-01-01','2026-02-01','2026-01-20',10000,1,2,false,10]);
  const week=goalProgress({...goal,metric:'rides',period:'week',target:3},rows,
    {start:'2025-12-29',end:'2026-01-20',asOfDay:'2026-01-19'});
  assert.equal(week.start,'2026-01-19');assert.equal(week.value,0);assert.equal(week.complete,true);
  assert.equal(goalProgress(goal,[rows[1]],{start:'2026-01-01',end:'2026-02-01',asOfDay:'2026-02-02'}).value,null);
  assert.equal(goalProgress(goal,[],{start:'2026-01-01',end:'2026-02-01',asOfDay:'2026-02-02',archivePartial:true}).complete,false);
  assert.equal(goalProgress(goal,[],{start:'2026-01-05',end:'2026-01-15',asOfDay:'2026-02-02'}).complete,false);
  assert.equal(goalProgress(goal,[],{start:'2026-02-01',end:'2026-03-01',asOfDay:'2026-01-20'}).value,null);
  assert.throws(()=>goalProgress(goal,[],{start:'2026-02-30',end:'2026-03-01',asOfDay:'2026-02-02'}));
});
test('matching uses shape when available, otherwise conservative name and distance suggestions',()=>{
  const a=row('a'),b=row('b','2026-01-06',{routeName:' RONDJE ',distanceMeters:10200}),
    c=row('c','2026-01-07',{routeName:'Andere'}),d=row('d','2026-01-08',{type:'indoor'}),e=row('e','2026-01-09',{ascentMeters:400});
  assert.deepEqual(matchRides([a,b,c,d,e],'a').map(x=>[x.row.id,x.method]),[['b','name-distance']]);
  const shape=polyline([[52,4],[52.01,4.01],[52.02,4.02]]),reverse=polyline([[52.02,4.02],[52.01,4.01],[52,4]]),
    far=polyline([[53,4],[53.01,4.01],[53.02,4.02]]);
  const matches=matchRides([a,b,c],'a',new Map([['a',shape],['b',far],['c',reverse]]));
  assert.deepEqual(matches.map(x=>[x.row.id,x.method]),[['c','route-shape']]);assert.equal(matches[0].overlap,1);
  assert.deepEqual(matchRides([a,b],'missing'),[]);
});
test('comparisons and duration profiles preserve unknown values and distinct rides',()=>{
  const a=row('a','2026-01-01',{averagePower:0}),b=row('b','2026-01-02',{distanceMeters:12000,averagePower:200});
  const values=compareRides(a,b);assert.equal(values[0].delta,2000);assert.equal(values[0].percent,20);
  assert.equal(values.find(x=>x.key==='averagePower').percent,null);assert.equal(values.find(x=>x.key==='averageHeartRate').delta,null);
  const profile=powerProfile([{id:'a',power:[{durationSeconds:5,watts:500}]},
    {id:'a',power:[{durationSeconds:60,watts:300}]},{id:'b',power:[{durationSeconds:5,watts:450}]},
    {id:'outside',power:[{durationSeconds:5,watts:900}]}],[a,b]);
  assert.deepEqual([profile[0].watts,profile[0].rideId,profile[0].secondWatts],[500,'a',450]);
  assert.equal(profile.find(x=>x.durationSeconds===60).watts,300);assert.equal(profile.at(-1).watts,null);
});
const nativeRide=r=>({...r,samples:Array.from({length:62},(_,elapsed)=>({elapsed,power:200}))});
test('profile batches use verified samples, cap work and preserve completed results',async()=>{
  const rows=Array.from({length:28},(_,i)=>row('native-'+i)),results=new Map(),progress=[];
  const args={rows,results,owner:'alice',getOwner:()=> 'alice',hasLocalDetails:()=>true,
    readRide:async id=>nativeRide(rows.find(r=>r.id===id)),wait:async()=>{},onProgress:p=>progress.push(p)};
  const first=await runPowerProfileBatch(args);assert.equal(first.completed,25);assert.equal(first.total,28);
  assert.equal(results.values().next().value.power[0].watts,200);
  const second=await runPowerProfileBatch(args);assert.equal(second.completed,28);assert.equal(second.failed,0);
  assert.ok(progress.length>25);
});
test('profile stops on rate limits or owner change and retries failed records safely',async()=>{
  const strava=row('strava-export-123','2026-01-05',{source:'strava-api'}),results=new Map();
  const args={rows:[strava],results,owner:'alice',getOwner:()=> 'alice',hasLocalDetails:()=>false,wait:async()=>{},
    requestStravaStreams:async()=>({ok:false,status:429})};
  const limited=await runPowerProfileBatch(args);assert.equal(limited.rateLimited,true);assert.equal(results.size,0);
  const failed=await runPowerProfileBatch({...args,requestStravaStreams:async()=>({ok:false,status:500})});
  assert.equal(failed.failed,1);assert.equal(results.size,1);
  const retried=await runPowerProfileBatch({...args,retryFailed:true,requestStravaStreams:async()=>({ok:false,status:403})});
  assert.equal(retried.authRequired,true);assert.equal(results.size,0);
  let owner='alice';const switched=new Map();
  await assert.rejects(runPowerProfileBatch({...args,results:switched,getOwner:()=>owner,
    requestStravaStreams:async()=>{owner='bob';return {ok:false,status:500};}}),/gestopt/);
  assert.equal(switched.size,0);
  const controller=new AbortController();controller.abort();
  await assert.rejects(runPowerProfileBatch({...args,signal:controller.signal}),/gestopt/);
});
test('profile reserves quota, stops on declined permission and never requests later rides',async()=>{
  const rows=[row('strava-export-1','2026-01-05',{source:'strava-api'}),row('strava-export-2','2026-01-04',{source:'strava-api'})];
  const results=new Map();let calls=0;
  const args={rows,results,owner:'alice',getOwner:()=> 'alice',hasLocalDetails:()=>false,wait:async()=>{}};
  const limited=await runPowerProfileBatch({...args,requestStravaStreams:async id=>{
    calls++;const r=rows.find(x=>x.id==='strava-export-'+id),time=Array.from({length:62},(_,i)=>i);
    return {ok:true,status:200,data:{activity:{...r,source:'strava-api',stravaActivityId:id},
      streams:{time,watts:time.map(()=>200)},rateLimit:{readLimit15Min:100,readUsage15Min:96}}};
  }});
  assert.equal(calls,1);assert.equal(results.size,1);assert.equal(limited.rateLimited,true);assert.ok(limited.retryAt>Date.now());
  const denied=await runPowerProfileBatch({...args,requestStravaStreams:async()=>{calls++;throw Error('Permission declined');}});
  assert.equal(calls,2);assert.equal(denied.authRequired,true);assert.equal(results.size,1);
});
