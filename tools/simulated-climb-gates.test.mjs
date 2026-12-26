import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {loadSimulatedRoute} from '../assets/simulated-routes.mjs';
import {SIMULATED_EXTRA_ROUTES,SIMULATED_CLIMB_PARTS} from '../assets/simulated-route-catalogue.mjs';
import {SIMULATED_CLIMB_LANDMARKS,buildSimulatedClimbGates,virtualClimbCategory} from '../assets/simulated-climb-gates.mjs';
import {createClimbTracker,rankPersonalClimbAttempts} from '../assets/ride-climb-records.js';
import {summarizeClimbTelemetry} from '../assets/climb-telemetry.mjs';
const fetcher=async url=>({ok:true,json:async()=>JSON.parse(await readFile(url,'utf8'))});
const load=id=>loadSimulatedRoute(id,{fetcher});
const landmarks=Object.fromEntries(await Promise.all(Object.entries(SIMULATED_CLIMB_LANDMARKS).map(async ([region,refs])=>[region,await Promise.all(refs.map(async ([id,name,routeId])=>{const {road}=await load(routeId);return {id,name,foot:road[0],top:road.at(-1)};}))])));
const gates=async id=>{const {road,stations,simulation}=await load(id);return buildSimulatedClimbGates({routeId:id,road,stations,region:simulation.region,landmarks:landmarks[simulation.region]});};
const names=g=>g.map(x=>x.name);

test('anchored names occur in correct directional order for full simulated mountain courses',async()=>{
 assert.deepEqual(names(await gates('sim-sellaronda-forward')),['Passo Gardena','Passo Sella','Passo Pordoi','Passo Campolongo']);
 assert.deepEqual(names(await gates('sim-sellaronda-reverse')),['Passo Campolongo','Passo Pordoi','Passo Sella','Passo Gardena']);
 assert.deepEqual(names(await gates('sim-marmotte-glandon')),['Col du Glandon','Col du Télégraphe','Col du Galibier','Alpe d’Huez']);
 assert.deepEqual(names(await gates('sim-marmotte-croix')),['Col de la Croix de Fer','Col du Télégraphe','Col du Galibier','Alpe d’Huez']);
 for(const id of ['sim-reverse-marmotte-glandon','sim-reverse-marmotte-croix']){
  const g=await gates(id);assert.equal(g[0]?.name,'Col du Galibier');assert(!names(g).includes('Alpe d’Huez'));
  assert.equal(g.at(-1)?.name,id.endsWith('glandon')?'Col du Glandon':'Col de la Croix de Fer');
 }
 assert.deepEqual(await gates('sim-huez-classic-rifnel-reverse'),[]);assert.deepEqual(await gates('sim-coast-hoeken-noordwijk'),[]);
 assert.equal(virtualClimbCategory(1000,100),null);assert.equal(virtualClimbCategory(10000,1000),'HC');
});

test('all 71 virtual routes have ordered non-overlapping, positive-gain gates and deterministic profile keys',async()=>{
 const index=await fetcher(new URL('../assets/simulated-routes/index.json',import.meta.url)).then(r=>r.json());
 let count=0;const keys=new Set();for(const {id} of [...index.routes,...SIMULATED_EXTRA_ROUTES,...SIMULATED_CLIMB_PARTS]){
  const {road,stations,simulation}=await load(id);const input={routeId:id,road,stations,region:simulation.region,landmarks:landmarks[simulation.region]};const g=buildSimulatedClimbGates(input);
  assert.deepEqual(g,buildSimulatedClimbGates(input));let last=0;
  for(const c of g){assert(c.startMeters>=last);assert(c.summitMeters<=simulation.distanceMeters-1);assert(c.ascentMeters>=120);assert(c.lengthMeters>=1500);assert(c.categoryStatus==='virtual'&&c.sourceKind==='terrain-derived-virtual');assert(Math.abs(stations.elevationAt(c.summitMeters)-stations.elevationAt(c.startMeters)-c.ascentMeters)<.051);assert(!keys.has(c.profileKey));keys.add(c.profileKey);last=c.summitMeters;count++;}
 }
 assert(count>50,`expected substantial named climb coverage: ${count}`);
});

test('real simulation loader exposes gates to existing ride HUD; measured attempt only, virtual label and no fake record',async()=>{
 const id='sim-sellaronda-forward',real=await load(id),[c]=real.climbs;
 assert.deepEqual(real.climbs,await gates(id));assert.equal(real.climbs.length,4);
 const html=await readFile(new URL('../ride.html',import.meta.url),'utf8');
 const start=html.indexOf('let simulatedClimbTracker=null'),end=html.indexOf('function updateWorldClimbDisplay(force = false)');
 assert(start>0&&end>start);
 const hud=[],activity={climbResults:[]},st={s:0},window={icsaActivity:activity,ICSA_I18N:{language:'nl'},icsaElapsed:()=>t};let t=0;
 const make=new Function('real','window','st','SIM_ROUTE_ID','simulatedStations','climbEventHud','createClimbTracker','summarizeClimbTelemetry','telemetry','SIM_LOOP','simulatedCompletedLaps',html.slice(start,end)+'return updateSimulatedClimbDisplay;');
 const update=make(real,window,st,id,real.stations,{render:x=>hud.push(x)},createClimbTracker,summarizeClimbTelemetry,{samples:[]},false,0);
 const tick=(s,elapsed)=>{st.s=s;t=elapsed;update(true);return hud.at(-1);};
 assert.equal(tick(c.startMeters-1,0).categoryLabel,'VIRTUELE KLIM');
 tick(c.startMeters+1,1);assert.equal(activity.climbResults.length,0);
 let elapsed=1;for(let s=c.startMeters+51;s<c.summitMeters;s+=50)tick(s,++elapsed);
 tick(c.summitMeters+1,++elapsed);assert.equal(activity.climbResults.length,1);
 const [record]=activity.climbResults;assert(record.complete&&record.category.includes('virtual'));assert.equal(record.averagePower,null);assert.equal(record.sourceKind,'terrain-derived-virtual');assert(record.elapsedSeconds>0);assert(record.personalBest);
 tick(c.summitMeters+2,++elapsed);assert.equal(activity.climbResults.length,1);
 window.icsaActivity=null;tick(0,0);assert.equal(hud.at(-1),null);
 assert(html.includes('if(SIM_ROUTE)return real.climbs;'),'warmup uses generated gate list');assert(html.includes('if(st.s>=LEN){updateWorldClimbDisplay(true);completeGardenaCourse();}'),'final gate is processed before ride finish');
});

test('virtual climbs and loader are versioned together in the offline shell',async()=>{
 const [html,loader,sw]=await Promise.all(['../ride.html','../assets/simulated-routes.mjs','../sw.js'].map(p=>readFile(new URL(p,import.meta.url),'utf8')));
 const imports=[...html.matchAll(/import\('\.\/assets\/(simulated-routes\.mjs\?v=\d+)'\)/g)].map(m=>m[1]);
 assert.equal(imports.length,2);assert.equal(new Set(imports).size,1);assert(sw.includes('/assets/'+imports[0]));
 const gate=loader.match(/from '\.\/(simulated-climb-gates\.mjs\?v=\d+)'/);assert(gate);assert(sw.includes('/assets/'+gate[1]));
});

test('a completed named virtual gate is rankable; teleport, wrong segment and incomplete attempts are not',async()=>{
 const [c]=await gates('sim-sellaronda-forward');const tracker=createClimbTracker([c]);const tick=(d,t,segmentId=c.segmentId)=>tracker.tick({progressMeters:d,elapsedSeconds:t,sampleElapsedSeconds:t,direction:'forward',lap:1,segmentId});
 tick(c.startMeters-1,0);assert.equal(tick(c.summitMeters+1,1).finished,null);tracker.reset();
 tick(c.startMeters-1,0);let finish=null;for(let d=c.startMeters+1,t=1;d<c.summitMeters+1;d+=50,t+=10){const r=tick(Math.min(d,c.summitMeters),t);finish=r.finished??finish;}
 if(!finish)finish=tick(c.summitMeters+1,10000).finished;
 assert(finish?.complete);assert(finish.elapsedSeconds>0);assert.equal(rankPersonalClimbAttempts([{id:'ride',climbResults:[finish]}],c.profileKey).length,1);assert.equal(rankPersonalClimbAttempts([{id:'ride',climbResults:[finish]}],'other').length,0);
 tracker.reset();tick(c.startMeters-1,0);assert.equal(tick(c.startMeters+1,1,'other').active,null);
});
