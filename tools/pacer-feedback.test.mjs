import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {pacerBuddyState,pacerBuddyPower,pacerBuddySpeed} from '../assets/pacer-buddy.mjs';
import {updatePacerGapTrend} from '../assets/pacer-gap-trend.mjs';
import {normalizeQuickPacers,quickPacerMarkup,readQuickPacers} from '../assets/quick-pacers.mjs';
import {rideSpeedStep} from '../assets/cycling-physics.js';
import {trimRideCornerSpeed} from '../assets/ride-cornering.js';

const ride=readFileSync(new URL('../ride.html',import.meta.url),'utf8').replace(/\r\n/g,'\n');
const hud=readFileSync(new URL('../assets/pacer-hud.mjs',import.meta.url),'utf8');
function functions(names){
 return names.map(name=>{
  const source=ride.match(new RegExp('^function '+name+'\\([^]*?^}','m'))?.[0];
  assert.ok(source,'missing '+name);return source;
 }).join('\n');
}
function startGroup({world=false,narrow=false}={}){
 const profiles=Array.from({length:5},(_,i)=>({id:'p'+i,watts:160+i*5,scale:1,enabled:true}));
 const actors=new Map(profiles.map(p=>[p.id,{model:{root:{visible:false}}}]));
 const placed=[], st={s:0,dist:0,v:0}, session={active:false,startedMoving:false,riders:[],lastHudAt:0,gapTrends:new Map()};
 const context={st,pacerSession:session,pacerActors:actors,settings:{pacers:profiles},window:{},
  WORLD_ROUTE:world,LOOP_ROUTE:false,LEN:10000,laneChoices:[-1.75,0,1.75],laneOffset:0,
  PACER_LONG_CLEARANCE:2.8,PACER_LATERAL_CLEARANCE:1.08,
  worldRouteRuntime:{sampleSurfaceAt:s=>({s})},bicycleProbeStations:()=>[],
  worldRideSurface:{isSingleTrack:()=>narrow,fitBicycle:(ref,lane,scale,out)=>{out.x=ref.s;out.z=narrow?0:lane;return true;}},
  mkPose:()=>({}),syncPacerActors(){},enabledPacerProfiles:p=>p,applyPacerCategoryAppearance(){},
  planPacerLanes(){},renderPacerHud(){},placeRiderOnRoad:(model,station,lane)=>{placed.push({station,lane});return true;}};
 const api=runInNewContext(functions(['makePacerRider','pacerSpawn','pacerForwardGap','pacerLaneAt','pacerPathsConflict','startPacerSession'])+'\n({startPacerSession})',context);
 api.startPacerSession();return {session,placed};
}
test('all pacers are placed at the start, close beside the rider on a wide road',()=>{
 const {session,placed}=startGroup();
 assert.equal(placed.length,5);
 assert.ok(session.riders.every(r=>!r.pending&&r.model.root.visible&&Math.abs(r.distance)<=3.2));
 assert.ok(session.riders.filter(r=>Math.abs(r.distance)<.1&&Math.abs(r.lane)>1).length>=2);
});
test('singletrack starts the entire group in close rows with fitted bikes',()=>{
 const {session,placed}=startGroup({world:true,narrow:true});
 assert.equal(placed.length,5);
 assert.ok(session.riders.every(r=>!r.pending&&r.model.root.visible&&r.distance>=2.8));
 assert.ok(Math.max(...session.riders.map(r=>r.distance))<=16);
});
test('buddy setting survives quick editing and appears in the editor',()=>{
 const rows=normalizeQuickPacers([{id:'a',name:'Jan',watts:180,buddy:true}]);
 assert.equal(rows[0].buddy,true);
 assert.match(quickPacerMarkup(rows),/data-quick-pacer-field="buddy" checked/);
 const row={dataset:{quickPacerId:'a',scale:'1'},querySelector:s=>({checked:true,value:s.includes('name')?'Jan':'180'})};
 assert.equal(readQuickPacers({querySelectorAll:()=>[row]})[0].buddy,true);
});
test('a buddy gradually rejoins and returns to its configured power',()=>{
 const st={dist:0,v:8,s:0,power:160},rider={id:'p',config:{watts:180,buddy:true,scale:1},
  distance:200,routeS:200,speed:8,power:180,lane:-1.75,laneTarget:-1.75,warmupDistance:0,
  hold:false,regrouping:false,finished:false,pending:false,cadencePhase:0,pose:{},probe:{},model:{root:{visible:false,scale:{setScalar(){}}}}};
 const session={active:true,startedMoving:true,riders:[rider],lastHudAt:0};
 const context={st,pacerSession:session,settings:{weight:75,pacerPowerPercent:100},
  window:{icsaActivity:{}},telemetry:{live:{power:160}},performance:{now:()=>0},$:()=>({}),
  WORLD_ROUTE:false,LOOP_ROUTE:false,LEN:100000,laneOffset:0,laneChoices:[-1.75,0,1.75],
  at(){},pacerGradePercent:()=>0,pacerTurnEnvelope:()=>({safeSpeed:15.2,pedalCut:false}),
  scaledPacerWatts:w=>w,pacerGradeMultiplier:()=>1,pacerWarmupFactor:()=>1,
  windComponentsMps:()=>({along:0,across:0}),strongestPacerWake:()=>1,
  rideSpeedStep,SURFACES:[{crr:.004}],trimRideCornerSpeed,pacerBuddyState,pacerBuddyPower,pacerBuddySpeed,
  activatePendingPacers(){},planPacerLanes(){},pacerForwardGap:(a,b)=>b.distance-a.distance,
  pacerPathsConflict:()=>false,placeRiderOnRoad:()=>false,renderPacerHud(){}};
 const api=runInNewContext(functions(['pacerTargetPower','updatePacerSimulation'])+'\n({updatePacerSimulation})',context);
 let regrouped=false,resumed=false,minSpeed=Infinity,maxPowerDuringRegroup=0;
 for(let i=0;i<5000;i++){
  st.dist+=.05*st.v;st.s=st.dist;api.updatePacerSimulation(.05,false);
  minSpeed=Math.min(minSpeed,rider.speed);
  if(rider.regrouping){regrouped=true;maxPowerDuringRegroup=Math.max(maxPowerDuringRegroup,rider.power);}
  if(regrouped&&!rider.regrouping&&rider.power>179)resumed=true;
 }
 assert.ok(regrouped&&resumed);assert.ok(minSpeed>0);assert.ok(maxPowerDuringRegroup<180);
});
test('gap arrows appear only for sustained movement and clear when steady or paused',()=>{
 function feed(gapAt){
  let state;
  for(let timeMs=0;timeMs<=4000;timeMs+=200)state=updatePacerGapTrend(state,{gap:gapAt(timeMs/1000),timeMs});
  return state;
 }
 for(const sign of [-1,1]){
  assert.equal(feed(t=>sign*(10+2*t)).direction,'away');
  assert.equal(feed(t=>sign*(20-2*t)).direction,'closer');
 }
 assert.equal(feed(t=>15+.2*t+.1*Math.sin(t*8)).direction,null);
 assert.equal(updatePacerGapTrend(feed(t=>10+2*t),{gap:18,timeMs:4200,paused:true}).direction,null);
 assert.ok(hud.includes('updatePacerGapTrend')&&hud.includes('data-role="trend"'));
});

test('a 180 W pacer stays ahead of a 157 W rider on flat, uphill and downhill roads',()=>{
 for(const grade of [0,6,-9]){
  const st={dist:0,v:0,s:0,power:157},rider={id:'p',config:{watts:180,buddy:false,scale:1},
   distance:0,routeS:0,speed:0,power:0,lane:-1.75,laneTarget:-1.75,warmupDistance:0,
   hold:false,regrouping:false,finished:false,pending:false,cadencePhase:0,pose:{},probe:{},
   model:{root:{visible:false,scale:{setScalar(){}}}}};
  const context={st,pacerSession:{active:true,startedMoving:true,riders:[rider],lastHudAt:0},
   settings:{weight:75,pacerPowerPercent:100},window:{icsaActivity:{}},telemetry:{live:{power:157}},
   performance:{now:()=>0},$:()=>({}),WORLD_ROUTE:false,LOOP_ROUTE:false,LEN:100000,
   laneOffset:0,laneChoices:[-1.75,0,1.75],at(){},pacerGradePercent:()=>grade,
   pacerTurnEnvelope:()=>({safeSpeed:Infinity,pedalCut:false}),scaledPacerWatts:w=>w,
   windComponentsMps:()=>({along:0,across:0}),strongestPacerWake:()=>1,
   rideSpeedStep,SURFACES:[{crr:.004}],trimRideCornerSpeed,pacerBuddyState,pacerBuddyPower,pacerBuddySpeed,
   activatePendingPacers(){},planPacerLanes(){},pacerForwardGap:(a,b)=>b.distance-a.distance,
   pacerPathsConflict:()=>false,placeRiderOnRoad:()=>false,renderPacerHud(){}};
  const step=runInNewContext(functions(['pacerGradeMultiplier','pacerTargetPower','updatePacerSimulation'])+'\nupdatePacerSimulation',context);
  for(let i=0;i<2400;i++){
   st.v=rideSpeedStep({speed:st.v,power:157,gradePercent:grade,mass:83,rollingResistance:.004,dt:.05,moving:true});
   st.dist+=st.v*.05;st.s=st.dist;step(.05,false);
  }
  assert.ok(rider.distance>st.dist,'grade '+grade+' gap '+(rider.distance-st.dist));
  assert.equal(Math.round(rider.power),grade===6?207:180);
 }
});
