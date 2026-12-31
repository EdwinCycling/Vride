import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {ObjectIndex,localPoint} from '../assets/landscape-objects/placement-engine.mjs';
import {planHerriotDalesClassicPeriod,herriotPeriodRaceLod,makeHerriotPeriodRaceModel} from '../assets/landscape-objects/herriot/period-race-placement.mjs';
import {createHerriotPeriodRaceKit,periodRaceManifestURL} from '../assets/landscape-objects/herriot/period-race.mjs';
import {createHerriot} from '../assets/landscape-objects/herriot/index.mjs';

const manifest=JSON.parse(readFileSync(periodRaceManifestURL,'utf8'));
const fresh=(overrides={})=>({manifest,index:new ObjectIndex(),ground:()=>0,
  roadDistance:(x,z)=>Math.max(0,Math.abs(x)-3),water:()=>false,
  obstacleAt:()=>false,protectedAt:()=>false,ownerAt:()=>'unit-test-owner',privatePremisesAt:()=>true,...overrides});

// Test fixtures describe complete compiled legs, not hard-coded planner stations.
function fixture(lengths=[12000,9291]){
  let startMeters=0,node='a';
  const profileLegs=lengths.map((lengthMeters,i)=>{
    const p={edgeId:`herriot-fixture-${i}`,fromNodeId:node,toNodeId:`node-${i}`,reverse:false,startMeters,lengthMeters};
    startMeters+=lengthMeters;node=p.toNodeId;return p;
  });
  const legs=profileLegs.map(({edgeId,fromNodeId,toNodeId,reverse})=>({edgeId,fromNodeId,toNodeId,reverse}));
  const trial={id:'tt-herriot-dales-classic',type:'time-trial',closed:false,start:'a',finishNodeId:node,
    distanceMeters:startMeters,recordKey:'fixture-record',legs,profileLegs};
  const frameAt=s=>{
    const leg=profileLegs.find(p=>s<=p.startMeters+p.lengthMeters)??profileLegs.at(-1);
    return {x:0,y:0,z:s,yaw:Math.PI,halfWidth:3,segmentId:leg.edgeId};
  };
  return {trial,frameAt};
}
const plan=(f,env=fresh())=>planHerriotDalesClassicPeriod({...f,env,eventApproved:true});

test('requires explicit event approval, a complete compiled historic TT and shared physical probes',()=>{
  const f=fixture();
  assert.equal(planHerriotDalesClassicPeriod({...f,env:fresh()}).items.length,0);
  for(const trial of [{...f.trial,id:'other'},{...f.trial,type:'circuit'},
    {...f.trial,distanceMeters:f.trial.distanceMeters+1},{...f.trial,closed:true},
    {...f.trial,finishNodeId:f.trial.start},{...f.trial,profileLegs:[]},
    {...f.trial,legs:f.trial.legs.map(l=>({...l,edgeId:'herriot-access'}))}]){
    const p=plan({...f,trial});assert.equal(p.items.length,0);assert.equal(p.decisions[0].ok,false);
  }
  for(const key of ['index','ground','roadDistance','water','obstacleAt','protectedAt','ownerAt','manifest']){
    const env=fresh();delete env[key];assert.equal(plan(f,env).items.length,0,key);
  }
  assert.equal(plan(f,fresh({manifest:{year:1940,region:'yorkshire-dales',assets:{}}})).items.length,0);
});

test('uses full compiled timing distance and changes finish when physical length changes',()=>{
  for(const lengths of [[12000,9291],[12000,10968],[13000,8500]]){
    const f=fixture(lengths),p=plan(f),end=lengths.reduce((a,b)=>a+b,0);
    assert.equal(p.courseKey,f.trial.recordKey);
    const start=p.items.find(i=>i.event==='start'&&i.role==='timing-board');
    const finish=p.items.find(i=>i.event==='finish'&&i.role==='timing-board');
    assert.ok(start&&finish);assert.equal(start.eventStation,0);assert.equal(finish.eventStation,end);
    assert.equal(finish.station,end);assert.equal(finish.z,end);assert.equal(finish.finishId,'tt-herriot-dales-classic:finish');
    assert.ok(p.items.filter(i=>i.event==='finish').every(i=>i.goalStation===end));
  }
});

test('a reversed compiled course uses the reversed physical frames and its own timing line',()=>{
  const f=fixture([7000,14291]),length=f.trial.distanceMeters;
  const legs=[...f.trial.legs].reverse().map(l=>({...l,reverse:!l.reverse,
    fromNodeId:l.toNodeId,toNodeId:l.fromNodeId}));
  let distance=0;
  const profileLegs=legs.map((l,i)=>{const lengthMeters=f.trial.profileLegs.at(-1-i).lengthMeters;
    const p={...l,startMeters:distance,lengthMeters};distance+=lengthMeters;return p;});
  const trial={...f.trial,start:f.trial.finishNodeId,finishNodeId:f.trial.start,legs,profileLegs};
  const frameAt=s=>{const p=profileLegs.find(l=>s<=l.startMeters+l.lengthMeters)??profileLegs.at(-1);
    return {x:0,y:0,z:length-s,yaw:0,halfWidth:3,segmentId:p.edgeId};};
  const p=plan({trial,frameAt});
  assert.equal(p.items.find(i=>i.event==='start'&&i.role==='timing-board').z,length);
  assert.equal(p.items.find(i=>i.event==='finish'&&i.role==='timing-board').z,0);
  assert.ok(p.items.some(i=>i.event==='finish'&&i.role==='spectator'));
});

test('only modest approved open-road objects, with spectators behind a measured rope',()=>{
  const f=fixture(),env=fresh(),p=plan(f,env),ids=new Set(p.items.map(i=>i.assetId.split('.').at(-1)));
  assert.deepEqual(ids,new Set(['raceStartBoard','raceFinishBoard','raceSpectator','raceClubNotice','raceRopeBarrier']));
  assert.equal(env.index.items.length,p.items.length);
  for(const event of ['start','finish']){
    const items=p.items.filter(i=>i.event===event);
    assert.equal(items.filter(i=>i.role==='timekeeper').length,1);
    const spectators=items.filter(i=>i.role==='spectator'),ropes=items.filter(i=>i.role==='rope');
    assert.ok(spectators.length>=2&&spectators.length<=3);assert.ok(ropes.length>=spectators.length);
    for(const a of spectators){
      const r=ropes.find(r=>r.station===a.station&&r.side===a.side);assert.ok(r);
      const frame=f.frameAt(a.station),outward=a.side*(Math.cos(frame.yaw)*(a.x-r.x)-Math.sin(frame.yaw)*(a.z-r.z));
      assert.ok(outward>=r.depth/2+Math.hypot(a.width,a.depth)/2+.35);
      assert.equal(a.animationMode,'spectate');
    }
  }
  for(let i=0;i<p.items.length;i++)for(let j=i+1;j<p.items.length;j++){
    const a=p.items[i],b=p.items[j],check=new ObjectIndex();check.reserve(a);
    assert.equal(check.conflict(b,.2),null,`${a.objectId} / ${b.objectId}`);
  }
});

test('unverified private property never receives club notices',()=>{
  const f=fixture(),without=fresh();delete without.privatePremisesAt;
  for(const env of [without,fresh({privatePremisesAt:()=>false}),fresh({privatePremisesAt:()=>undefined})]){
    const p=plan(f,env);assert.ok(p.items.length);assert.ok(p.items.every(i=>i.role!=='club-notice'));
  }
  const p=plan(f,fresh({privatePremisesAt:(x,z)=>Math.abs(x)%1<.1}));
  assert.ok(p.items.every(i=>i.role!=='club-notice'));
});

test('an approved existing club venue can be reused without creating a timing line',()=>{
  const f=fixture(),venue={id:'yard',use:'cycle-club',clubUseApproved:true,ownerId:'unit-test-owner',
    station:500,x:18,z:500,yaw:0,width:5,depth:5};
  const env=fresh({clubFacilities:[venue,venue]}),p=plan(f,env);
  const notices=p.items.filter(i=>i.facilityId==='yard');
  assert.equal(notices.length,1);
  assert.equal(notices[0].event,null);assert.equal(notices[0].eventStation,null);
  assert.equal(notices[0].finishId,null);assert.equal(notices[0].variant,0);
  for(const overrides of [{clubUseApproved:false},{ownerId:'other-owner'},{use:'unknown'}]){
    const q=plan(f,fresh({clubFacilities:[{...venue,...overrides}]}));
    assert.ok(!q.items.some(i=>i.facilityId==='yard'));
  }
  const q=plan(f,fresh({clubFacilities:[venue],protectedAt:(x,z)=>Math.abs(z-500)<5}));
  assert.ok(!q.items.some(i=>i.facilityId==='yard'));
});

test('water, roads, protected paths, solids and steep ground reject candidates without forcing',()=>{
  const f=fixture();
  for(const overrides of [{water:()=>true},{roadDistance:()=>0},{protectedAt:()=>true},
    {obstacleAt:()=>true},{ground:(x,z)=>x*.25},{ground:()=>NaN},{water:()=>undefined},
    {ownerAt:()=>null},{ownerAt:(()=>{let n=0;return ()=>++n%2?'a':'b';})()}]){
    const env=fresh(overrides),p=plan(f,env);assert.equal(p.items.length,0);assert.equal(env.index.items.length,0);
    assert.ok(p.decisions.some(d=>d.ok===false));
  }
});

test('other owners retain their reservations and unknown sightlines fail closed',()=>{
  const f=fixture(),env=fresh();env.index.reserve({x:0,z:10000,y:0,yaw:0,width:500,depth:30000,kind:'existing'});
  const before=structuredClone(env.index.items),p=plan(f,env);
  assert.equal(p.items.length,0);assert.deepEqual(env.index.items,before);
  assert.equal(plan(f,fresh({obstacleAt:(x,z,lo)=>lo>1?undefined:false})).items.length,0);
});

test('a blocked or non-historical physical finish does not move the timing line',()=>{
  const f=fixture(),original=f.frameAt;
  f.frameAt=s=>s>f.trial.distanceMeters-30?{...original(s),segmentId:'modern-road'}:original(s);
  const p=plan(f);assert.ok(p.items.some(i=>i.event==='start'));
  assert.ok(p.items.every(i=>i.event!=='finish'));
  assert.ok(p.decisions.some(d=>d.event==='finish'&&d.reason==='physical timing frame unavailable'));
});

test('placements, resident wardrobe and animation seeds are deterministic after rebuilding',()=>{
  const f=fixture(),a=plan(f),b=plan(f);
  assert.deepEqual(a,b);assert.equal(new Set(a.items.map(i=>i.objectId)).size,a.items.length);
  for(const i of a.items){assert.ok(i.variant>=0&&i.variant<4);assert.ok(i.wardrobeVariant>=0&&i.wardrobeVariant<4);
    assert.equal(i.animationSeed,i.seed);assert.ok(i.near<i.hide);}
});

test('LOD thresholds preserve identity and do not construct beyond the hide distance',()=>{
  const i={near:32,hide:110};
  assert.equal(herriotPeriodRaceLod(i,30),'near');assert.equal(herriotPeriodRaceLod(i,35,'near'),'near');
  assert.equal(herriotPeriodRaceLod(i,39,'near'),'far');assert.equal(herriotPeriodRaceLod(i,20,null,35),'far');
  assert.equal(herriotPeriodRaceLod(i,111),null);assert.equal(herriotPeriodRaceLod(i,115,'far'),'far');
  assert.equal(herriotPeriodRaceLod(i,119,'far'),null);assert.equal(herriotPeriodRaceLod(i,NaN),null);
});

test('models use the central residents in both LODs, with stationary timekeepers and local spectator motion',async()=>{
  const p=plan(fixture()),kit=createHerriot(),race=createHerriotPeriodRaceKit({herriotKit:kit});
  try{
    for(const role of ['timing-board','timekeeper','spectator'])for(const lod of ['near','far']){
      const item=p.items.find(i=>i.event==='finish'&&i.role===role);
      const model=await makeHerriotPeriodRaceModel(item,race,lod);
      assert.equal(model.userData.objectId,item.objectId);assert.equal(model.userData.finishId,item.finishId);
      if(role!=='timing-board'){
        assert.ok(model.userData.roleId);model.userData.update(7);model.userData.update(27);
        assert.deepEqual(model.position.toArray(),[0,0,0]);
      }
    }
    await assert.rejects(makeHerriotPeriodRaceModel({...p.items[0],assetId:'yorkshire.1940.raceFinishCloth'},race,'near'));
  }finally{race.dispose();await kit.dispose();}
});
