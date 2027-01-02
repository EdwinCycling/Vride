import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createLimburgRide} from '../../assets/limburg-matrix/ride-route.mjs';
import {createClimbTracker} from '../../assets/ride-climb-records.js';
import {createRideCooldown} from '../../assets/ride-cooldown.mjs';

const read=p=>JSON.parse(fs.readFileSync(new URL('../../assets/limburg-matrix/'+p,import.meta.url),'utf8'));
const [matrix,descents,scene]=['matrix.json','descents.json','scene/manifest.json'].map(read);
const ride=createLimburgRide(matrix,descents,scene.streets,'limburgs-mooiste');
const html=fs.readFileSync(new URL('../../ride.html',import.meta.url),'utf8');
function section(start,end){
 const a=html.indexOf(start),b=html.indexOf(end,a);
 assert.ok(a>=0&&b>a,start);return html.slice(a,b);
}

test('actual Limburg climb HUD shows a profile label for unclassified climbs',()=>{
 const rendered=[],activity={durationSeconds:0},st={s:0};
 const window={ICSA_I18N:{language:'nl'},icsaActivity:activity,icsaElapsed:()=>st.s/5};
 const hud=Function('window','real','st','LIMBURG_RIDE','SIM_LOOP','SIM_ROUTE_ID','createClimbTracker',
  'climbEventHud','simulatedStations','telemetry','summarizeClimbTelemetry',
  section('let simulatedClimbTracker=','let standaloneClimbTracker=')+';return updateSimulatedClimbDisplay;')(
  window,ride,st,true,false,'limburgs-mooiste',createClimbTracker,{render:v=>rendered.push(v)},
  ride.stations,{samples:[]},()=>({}));
 const c=ride.climbs.find(c=>c.startMeters>1&&c.lengthMeters>20);
 st.s=c.startMeters-1;hud(true);
 st.s=c.startMeters+1;hud(true);
 assert.equal(rendered.at(-1).name,c.name);
 assert.equal(rendered.at(-1).category,'Routeprofiel');
 for(let s=st.s+50;s<c.summitMeters;s+=50){st.s=s;hud(true);}
 st.s=c.summitMeters;hud(true);
 assert.equal(activity.climbResults[0].category,'Routeprofiel');
 assert.ok(rendered.every(r=>!r||!String(r.category).includes('undefined')));
});

test('actual selector search keeps the full route distinct from the 19 km fallback',()=>{
 const source=section('function selectedRideSearch()','function loadSelectedRideBeforePairing()');
 const search=Function('QA_FULL_ROUTES','selectedNativeQA','selectedRoute','selectedAtlasStandalone',
  'atlasStandaloneSearch','selectedSimulation','keepLocalTestTrainer',source+';return selectedRideSearch();');
 const make=id=>search(false,null,'custom',null,()=>null,{id},s=>s);
 const full=make('limburgs-mooiste'),short=make('agr-heiweg-bemelerberg');
 const same=Function('readAtlasStandalone',section('function sameRideSelection(','function loadedRideSearch()')+';return sameRideSelection;')(()=>null);
 assert.equal(new URLSearchParams(full).get('simRoute'),'limburgs-mooiste');
 assert.equal(same(full,full+'&testTrainer=1'),true);
 assert.equal(same(full,short),false);
 assert.equal(ride.simulation.distanceMeters,130884.9);
});

test('actual simulated finish branch opens cooldown only at the full route endpoint',()=>{
 const st={s:0,dist:0,v:10,target:10,power:10},activity={},cooldown=createRideCooldown();
 const dialog={open:false,hidden:false,showModal(){this.open=true;}};
 const get=()=>dialog;
 const telemetry={hrAt:0,live:{heartRate:null,elevation:100}};
 const calls=[];
 const start=section('  function startRideCooldown(', '  function finishRideCooldown(');
 const finish=section('  function settleRideAtFinish()', '  completeWorldMountainCourse =');
 const tick=section('    else if (SIM_ROUTE) {','    else if (FINITE_COURSE)').replace('else if (SIM_ROUTE)','if (SIM_ROUTE)');
 const run=Function('st','activity','rideCooldown','telemetry','$','LEN','SIM_ROUTE','FINITE_COURSE',
  'snap','cooldownSummary','nativeEvidenceCapture','segment','liveMeasuredPower','setLiveRideHudActive',
  'autoPause','stopPacerSession','rideControlCenter','renderRideCooldown','sendGrade','updateWorldClimbDisplay',
  'gardenaTerminalMetrics','rideCooldownPerformance',
  'let completeGardenaCourse;'+start+finish+';return dt=>{'+tick+'};')(
  st,activity,cooldown,telemetry,get,ride.simulation.distanceMeters,true,false,()=>calls.push('snap'),
  ()=>({}),{settle(){}},0,()=>100,()=>{},{reset(){}},()=>{},{close(){}},()=>{},()=>{},()=>{},
  null,null);
 st.s=st.dist=19060;run(1);assert.equal(cooldown.active,false);
 st.s=st.dist=ride.simulation.distanceMeters-10;run(.5);assert.equal(cooldown.active,false);
 run(.5);assert.equal(st.s,ride.simulation.distanceMeters);assert.equal(st.dist,ride.simulation.distanceMeters);
 assert.equal(activity.openCourseFinished,true);assert.equal(activity.pauseReason,'cooldown');
 assert.equal(cooldown.get().reason,'finish');assert.equal(dialog.open,true);assert.equal(st.v,0);
 assert.equal(cooldown.start({now:performance.now(),reason:'finish'}),false);
});

test('cooldown requires ten observed seconds without power',()=>{
 const c=createRideCooldown();c.start({now:0,reason:'finish'});
 for(let now=1000;now<10000;now+=1000)assert.equal(c.update({now,connected:true,power:0,measuredAt:now}).complete,false);
 assert.equal(c.update({now:10000,connected:true,power:0,measuredAt:10000}).complete,true);
});
