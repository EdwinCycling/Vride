import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {roadDressing,roadDressingAttribute,installWorldRoadDressing} from '../assets/world-road-materials.js';

test('visual dressing follows named ground, not the current ride mode or broad Italy name',()=>{
  assert.equal(roadDressing({id:'pienza-route'}),1);
  assert.equal(roadDressing({id:'pienza-close'}),1);
  assert.equal(roadDressing({id:'pienza-to-leuven'}),0);
  assert.equal(roadDressing({id:'leuven-city-route'}),0);
  assert.equal(roadDressing({id:'paris-quai',roadFinish:'paris-setts'}),2);
  assert.equal(roadDressing({id:'flanders',roadFinish:'paris-setts',kind:'trail'}),0);
});
test('Pienza road colour tapers at approach junctions and keeps metre UVs with no height or contact change',()=>{
  const uv=Float32Array.from([0,0,1,.25,.5,1.3,1,2.9]);
  const result=roadDressingAttribute({id:'pienza-route'},uv,7,30);
  assert.deepEqual([...result].filter((_,i)=>i%4===0),[0,7,3.5,7]);
  assert.equal(result[2],0);
  assert.ok(result[6]>0&&result[6]<1);
  assert.ok(result[10]>.99);
  assert.ok(result[14]<.1);
  const base=roadDressingAttribute({id:'leuven-city-route'},uv,7,30);
  assert.deepEqual([...base].filter((_,i)=>i%4===2),[0,0,0,0]);
});
test('only rendered pavement consumes the route-dressing attributes',()=>{
  const html=readFileSync(new URL('../ride.html',import.meta.url),'utf8');
  assert.match(html,/if\(!finish\)return worldRoadMaterial/);
  assert.match(html,/installWorldRoadDressing\(THREE,material,\{finish/);
  assert.match(html,/new THREE.BufferAttribute\(roadDressingAttribute\(segment,allUvs,layout.width,layout.mapLength,\{positions:allPositions,junctionCenter:pienzaJunctionCenter,historicalAprons\}\),4\)/);
});


test('singles, reverse, combos and time trials use the same rendered Pienza segments',async()=>{
  const {WORLD_CIRCUITS}=await import('../assets/world-circuits.js');
  const {WORLD_TIME_TRIALS}=await import('../assets/world-time-trials.js');
  for(const id of ['pienza','pienza-reverse','borderlands-pienza-duo','stelvio-pienza-xl','tt-pienza-hills','tt-remco-flanders-pienza']){
    const course=[...WORLD_CIRCUITS,...WORLD_TIME_TRIALS].find(x=>x.id===id);
    assert.ok(course,id);
    assert.ok(course.edges.some(id=>roadDressing({id:id.replace(/^-/,'')})===1),id);
  }
  const flanders=WORLD_TIME_TRIALS.find(t=>t.id==='tt-flanders-classic').edges.map(id=>id.replace(/^-/,'')).map(id=>[id,roadDressing({id})]);
  assert.ok(flanders.some(([id,finish])=>id==='tuesday-flanders-route'&&finish===2));
  assert.ok(flanders.every(([id,finish])=>finish===(id==='tuesday-flanders-route'?2:0)));
});

test('regional textures defer canvas allocation until the selected material compiles',()=>{
  const fakeMaterial=()=>({onBeforeCompile(){},customProgramCacheKey(){return 'asphalt';}});
  const realDocument=globalThis.document;
  const sizes=[];
  globalThis.document={createElement(){
    return {
      set width(value){sizes.push(value);},
      getContext(){throw new Error('test canvas sentinel');}
    };
  }};
  try{
    const gravel=fakeMaterial(),stone=fakeMaterial();
    installWorldRoadDressing({},gravel,{finish:1});
    installWorldRoadDressing({},stone,{finish:2});
    assert.deepEqual(sizes,[]);
    assert.notEqual(gravel.customProgramCacheKey(),stone.customProgramCacheKey());
    assert.throws(()=>gravel.onBeforeCompile({}),/test canvas sentinel/);
    assert.deepEqual(sizes,[1024,1024]);
    sizes.length=0;
    assert.throws(()=>stone.onBeforeCompile({}),/test canvas sentinel/);
    assert.deepEqual(sizes,[512,512]);
  }finally{
    if(realDocument===undefined)delete globalThis.document;
    else globalThis.document=realDocument;
  }
});
test('Pienza shared surface uses one world-locked dusty junction field and tapers back to distinct materials',async()=>{
 const {pienzaJunctionDressing,PIENZA_JOIN_RADIUS_M}=await import('../assets/world-road-materials.js');
 const core={id:'pienza-route',to:'pienza-finish'},arm={id:'border-pienza-return-south',to:'pienza-finish'},other={id:'leuven-city-route',to:'pienza-finish'};
 assert.equal(roadDressing(arm),1);assert.equal(roadDressing(other),0);
 const center=[13637.74,8437.56];
 for(const d of [0,2,7,10,12])assert.equal(pienzaJunctionDressing(core,d),pienzaJunctionDressing(arm,d));
 assert(pienzaJunctionDressing(core,10)>0&&pienzaJunctionDressing(core,10)<.5);
 assert.equal(pienzaJunctionDressing(core,PIENZA_JOIN_RADIUS_M),1);assert.equal(pienzaJunctionDressing(arm,PIENZA_JOIN_RADIUS_M),0);
 const u=Float32Array.from([0,8]);const points=Float32Array.from([center[0]+2,319,center[1]+1]);const opts={positions:points,junctionCenter:center};
 assert.equal(roadDressingAttribute(core,u,7,1000,opts)[2],roadDressingAttribute(arm,u,7,1000,opts)[2]);
 assert.equal(roadDressingAttribute(other,u,7,1000,opts)[2],0);
});
test('near Pienza finish, true gravel cover grows independently of dust; asphalt carryover and other endpoints stay unchanged',async()=>{
 const {whiteGravelCoverage}=await import('../assets/world-road-materials.js');
 for(const v of [0,.08,.2,.3])assert.equal(whiteGravelCoverage(v,15),v);
 assert(whiteGravelCoverage(.5,20)>.6);assert(whiteGravelCoverage(.7,27)>.9);assert.equal(whiteGravelCoverage(1,34),1);
 for(const v of [.1,.4,.7,1])assert.equal(whiteGravelCoverage(v,35),v);
 let previous=0;for(let i=0;i<=100;i++){const v=whiteGravelCoverage(i/100,20);assert(v>=previous&&v+1e-12>=i/100&&v<=1);previous=v;}
 // The two asphalt approach arms never exceed the common .30 dust cover.
 const {pienzaJunctionDressing}=await import('../assets/world-road-materials.js');const arm={id:'border-pienza-return-south',to:'pienza-finish'};
 for(let d=0;d<=35;d+=.25){const w=pienzaJunctionDressing(arm,d);assert.equal(whiteGravelCoverage(w,d),w);}
});
