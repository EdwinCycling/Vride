import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../assets/vendor/three/0.160.0/build/three.module.js';
import {planRoadsideLife, createRoadsideLife, roadsideLifeBudget, worldWildlifeRegion, REGIONAL_WILDLIFE} from '../assets/ride-roadside-life.js';
const plans=id=>Array.from({length:80},(_,i)=>planRoadsideLife(id,i));
test('roadside life varies by ride with empty sections and bounded group sizes',()=>{
 const a=plans('a');
 assert.deepEqual(plans('a'),a);
 assert.notDeepEqual(plans('b'),a);
 assert.ok(a.includes(null));
 assert.ok(a.slice(2,6).some(p=>p?.kind==='feed'));
 assert.deepEqual(new Set(a.filter(Boolean).map(p=>p.kind)),new Set(['fans','wildlife','feed']));
 assert.ok(new Set(a.filter(Boolean).map(p=>p.count)).size>=5);
 assert.equal(roadsideLifeBudget(15).maxActors,3);
 assert.equal(roadsideLifeBudget(100).maxActors,9);
});
function fixture(extras={}) {
 const scene=new THREE.Scene();
 const life=createRoadsideLife(THREE,{scene,roadAt:(distance,position,lane=0)=>({x:distance,z:lane,y:0,tx:1,tz:0,laneAvailable:3.5-Math.abs(lane)}),
  roadClearance:(x,z)=>Math.abs(z),groundAt:()=>0,...extras});
 return {life,root:scene.children[0]};
}
test('bidon helper reaches toward the rider with a bottle, from the asphalt edge',()=>{
 const {life,root}=fixture(),rideId='a';
 const plan=plans(rideId).find(p=>p?.kind==='feed');
 life.update({rideId,position:plan.position-65,detail:100,time:0});
 const feeder=root.children.flatMap(group=>group.children).find(o=>Math.abs(o.position.x-plan.position)<7&&o.children.some(arm=>arm.isGroup&&arm.children.some(b=>b.isGroup)));
 const arm=feeder.children.find(a=>a.isGroup&&a.children.some(b=>b.isGroup)),initial=arm.rotation.x;
 life.update({rideId,position:plan.position,detail:100,time:2});
 assert.ok(arm.rotation.x<initial-.5);
 assert.equal(Math.abs(feeder.position.z),3.2);
 life.update({rideId:undefined,position:plan.position,detail:100,time:3});
 assert.equal(root.visible,false);
 assert.equal(life.visibleActors(),0);
});
test('wildlife moves off-road; no animals placed in water or on a bridge',()=>{
 const rideId='bike',region='woodland',p=Array.from({length:100},(_,i)=>planRoadsideLife(rideId,i,region)).find(p=>p?.kind==='wildlife'&&p.species==='hare');
 assert.ok(p);
 const {root,life}=fixture();
 life.update({rideId,position:p.position,region,detail:100,time:0});
 const actor=root.children.flatMap(group=>group.children).find(a=>Math.abs(a.position.x-p.position)<20);
 const before=actor.position.clone();
 life.update({rideId,position:p.position,region,detail:100,time:3});
 assert.ok(before.distanceTo(actor.position)>.1);
 assert.ok(Math.abs(actor.position.z)>6);
 for(const extras of [{isWater:()=>true},{roadAt:()=>({x:0,z:0,y:0,tx:1,tz:0,kind:'deck'})}]){
  const f=fixture(extras);f.life.update({rideId,position:p.position,region,detail:100,time:0});
  assert.equal(f.life.visibleActors(),0);
 }
});

test('native streamed ground arriving later remounts eligible actors without moving the rider',()=>{
 let loaded=false;const {life}=fixture({groundAt:()=>loaded?0:NaN});
 const p=planRoadsideLife('streamed',0);const args={rideId:'streamed',position:p.position-30,detail:100,time:0};
 life.update({...args,surfaceKey:null});assert.equal(life.visibleActors(),0);
 loaded=true;life.update({...args,surfaceKey:'tile-a'});assert.ok(life.visibleActors()>0);
 loaded=false;life.update({...args,surfaceKey:'tile-b'});assert.equal(life.visibleActors(),0);
});

test('fallback spectator has independently animated arms with only three draws',()=>{
 const {life,root}=fixture(),rideId='fan-check',position=planRoadsideLife(rideId,0).position;
 for(const detail of [30,50,30]){
  life.update({rideId,position,detail,time:0});
  const actor=root.children[0].children[0];
  let meshes=0;actor.traverseVisible(o=>{if(o.isMesh)meshes++});
  assert.equal(meshes,3);
  const arm=actor.children.find(c=>c.isGroup),initial=arm.rotation.x;
  life.update({rideId,position,detail,time:1});
  assert.notEqual(arm.rotation.x,initial);
 }
});

test('all world route classes get authored distinct safe animals; no new animal crossing schedules',()=>{for(const [id,region] of Object.entries({'alpine-valley-native-a-b':'valley','pienza-route':'tuscan','tuesday-border-route':'borderlands','pine-hollow-mtb':'woodland','leckhampton-native-a-b':'cotswold','coast-east':'coastal','sahara-dunes':'desert','windy-canyon':'canyon','track-loop':'track','leuven-city-route':'urban','stelvio-ai-climb':'alpine','tuesday-flanders-route':'flat'})){assert.equal(worldWildlifeRegion(id),region);const all=Array.from({length:80},(_,i)=>planRoadsideLife('regional-check',i,region));assert.ok(all.filter(p=>p?.kind==='wildlife').every(p=>REGIONAL_WILDLIFE[region].includes(p.species)));assert.deepEqual(all.map(p=>p&&[p.cell,p.position,p.kind,p.kind==='wildlife'?null:p.count,p.side]),Array.from({length:80},(_,i)=>{const p=planRoadsideLife('regional-check',i);return p&&[p.cell,p.position,p.kind,p.kind==='wildlife'?null:p.count,p.side];}));}assert.ok(REGIONAL_WILDLIFE.desert.includes('eagle'));assert.deepEqual(REGIONAL_WILDLIFE.track,['bird']);});
test('new native goat and rabbit fallback stay grounded across every motion sample, bounded groups, no water/bridge placement',()=>{for(const [region,species] of [['valley','goat'],['cotswold','rabbit']]){let rideId='native-world-fauna';const p=Array.from({length:120},(_,i)=>planRoadsideLife(rideId,i,region)).find(p=>p?.kind==='wildlife'&&p.species===species);assert.ok(p);const {root,life}=fixture();for(let t=0;t<12;t+=.25){life.update({rideId,position:p.position,region,detail:100,time:t});const actors=root.children.flatMap(g=>g.children).filter(a=>a.name===`Procedural roadside ${species}`);assert.ok(actors.length>0&&actors.length<=3);assert.ok(actors.every(a=>a.position.y===0&&Math.abs(a.position.z)>=7.65));}const f=fixture({isWater:(x,z)=>Math.abs(z)>6});f.life.update({rideId,position:p.position,detail:100,region,time:0});assert.equal(f.root.children.flatMap(g=>g.children).filter(a=>a.name===`Procedural roadside ${species}`).length,0);const cliff=fixture({groundAt:(x,z)=>Math.abs(z)%1.3});cliff.life.update({rideId,position:p.position,detail:100,region,time:0});assert.equal(cliff.root.children.flatMap(g=>g.children).filter(a=>a.name===`Procedural roadside ${species}`).length,0);}});

test('optional verified source owner suppression removes only existing standing wildlife and restores it, fans/feed unchanged',()=>{const rideId='native-world-fauna',region='valley',f=fixture(),p=planRoadsideLife(rideId,1,region);assert.equal(f.life.supportsWildlifeSuppression,true);const args={rideId,position:p.position,region,detail:100,time:0};f.life.update(args);assert.ok(f.life.visibleActors()>0);f.life.update({...args,suppressWildlife:true});assert.equal(f.life.visibleActors(),0);f.life.update({...args,suppressWildlife:false});assert.ok(f.life.visibleActors()>0);const feed=Array.from({length:15},(_,i)=>planRoadsideLife(rideId,i,region)).find(p=>p?.kind==='feed');f.life.update({...args,position:feed.position,suppressWildlife:true});assert.ok(f.life.audit().bidonStations.length>0);f.life.update({...args,position:planRoadsideLife(rideId,0,region).position,suppressWildlife:true});assert.ok(f.life.visibleActors()>0);});

test('bidon feet follow banked pavement at different widths and detail levels, even above low terrain',()=>{
  const plan=plans('a').find(p=>p?.kind==='feed');
  for(const width of [1.65,2.4,3.5,5.25])for(const direction of [-1,1]){
    const {life,root}=fixture({
      groundAt:()=>-20,
      roadAt:(x,_,lane=0)=>({x,y:5+.04*lane,z:lane*direction,tx:direction,tz:0,laneAvailable:width-Math.abs(lane)})
    });
    for(const detail of [30,85,100,30]){
      life.update({rideId:'a',position:plan.position,detail,time:0});
      const [person]=root.children.flatMap(group=>group.children);
      assert.ok(person);
      const {x,y,z}=person.position;
      assert.ok(Math.abs(width-Math.abs(z)-.30)<1e-6);
      assert.ok(Math.abs(y-5-.04*z*direction)<1e-6);
      assert.ok(Math.cos(person.rotation.y)*z<0);
      assert.equal(life.audit().bidonStations[0],Math.round(x));
    }
  }
});
test('no bidon helper on a deck, water, junction or where the edge cannot be sampled',()=>{
  const plan=plans('a').find(p=>p?.kind==='feed');
  for(const invalid of [{kind:'deck'},{junctionProbe:2},{laneAvailable:NaN},{laneAvailable:1},{blocked:true}]){
    const {life}=fixture({roadAt:(x,_,lane=0)=>({x,y:0,z:lane,tx:1,tz:0,laneAvailable:3-Math.abs(lane),...invalid}),isWater:()=>!!invalid.blocked});
    life.update({rideId:'a',position:plan.position,detail:100,time:0});
    assert.deepEqual(life.audit().bidonStations,[]);
  }
});

test('regional herds, packs and flocks are deterministic and bounded',()=>{
 const found=new Set();
 for(const region of ['alpine','valley','cotswold','tuscan','flat','legacy-flat','coastal','woodland','desert','canyon','urban','track','borderlands']){
  for(let cell=0;cell<100;cell++){
   const p=planRoadsideLife('herd-check',cell,region);
   assert.deepEqual(p,planRoadsideLife('herd-check',cell,region));
   if(p?.kind!=='wildlife')continue;
   found.add(p.species);
   assert.ok(p.count>=1&&p.count<=9);
   if(['cow','sheep'].includes(p.species))assert.ok(p.count>=5);
   if(['ibex','deer','horse'].includes(p.species))assert.ok(p.count>=3);
   if(p.species==='wolf')assert.ok(p.count>=2&&p.count<=3);
  }
 }
 for(const species of ['cow','sheep','ibex','wolf','deer','horse','eagle','gull','bird'])assert.ok(found.has(species),species);
});

function herdPlan(species,region){
 return Array.from({length:500},(_,i)=>planRoadsideLife('herd-placement',i,region)).find(p=>p?.kind==='wildlife'&&p.species===species);
}
function nearbyAnimals(root,position){
 return root.children.flatMap(group=>group.children).filter(body=>Math.abs(body.position.x-position)<12&&Math.abs(body.position.z)>11);
}
test('herds stay clustered on one safe side, remain rooted and restore on reverse travel',()=>{
 for(const [species,region] of [['cow','flat'],['sheep','tuscan'],['ibex','alpine'],['wolf','woodland'],['deer','woodland'],['horse','cotswold']]){
  const p=herdPlan(species,region);assert.ok(p,species);
  const {life,root}=fixture({groundAt:(x,z)=>z*.025});
  const args={rideId:'herd-placement',position:p.position,region,detail:100,time:0};
  life.update(args);
  const actors=nearbyAnimals(root,p.position);assert.equal(actors.length,p.count,species);
  const original=actors.map(a=>a.position.clone());
  assert.ok(actors.every(a=>Math.sign(a.position.z)===p.side&&Math.abs(a.position.z)>=8));
  for(let t=1;t<=5;t++)life.update({...args,time:t});
  actors.forEach((a,i)=>assert.deepEqual(a.position.toArray(),original[i].toArray()));
  life.update({...args,position:p.position+500,time:6});
  life.update({...args,time:7});
  const returned=nearbyAnimals(root,p.position);
  assert.deepEqual(returned.map(a=>a.position.toArray()),original.map(p=>p.toArray()));
  for(const extras of [{isWater:()=>true},{groundAt:(x,z)=>Math.abs(z)%1.3}]){
   const f=fixture(extras);f.life.update(args);
   assert.equal(nearbyAnimals(f.root,p.position).length,0,species);
  }
 }
});

test('eagle and gull glides stay off the road',()=>{
 for(const [species,region] of [['eagle','alpine'],['gull','coastal']]){
  const p=herdPlan(species,region);assert.ok(p);
  const {life,root}=fixture();
  const args={rideId:'herd-placement',position:p.position,region,detail:100,time:0};
  life.update(args);
  const actors=nearbyAnimals(root,p.position);assert.equal(actors.length,p.count);
  const start=actors[0].position.clone();
  for(let t=1;t<30;t+=.25){
   life.update({...args,time:t});
   assert.ok(actors.every(a=>Math.sign(a.position.z)===p.side&&Math.abs(a.position.z)>=9&&a.position.y>5));
  }
  assert.ok(start.distanceTo(actors[0].position)>.1);
 }
});
