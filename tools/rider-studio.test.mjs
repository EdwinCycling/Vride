import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../assets/vendor/three/0.160.0/build/three.module.js';
import { createRiderStudio, selectRiderDetail } from '../assets/rider-studio.js';
const studio=createRiderStudio(T), spec={id:'a',base:'#f1b527',accent:'#192531',shorts:'#18202e'};
const newRider=id=>studio.create(id,spec);
test('one shared skinned draw per cyclist, distance and slider bound a 30-rider pack',()=>{
  assert.deepEqual([15,55,100].map(d=>selectRiderDetail(d,1)),[0,1,2]);
  assert.equal(selectRiderDetail(100,10000),0);
  const model=newRider('qa');const counts=[];for(const d of [15,55,100]){studio.setDetail(model,d,1);const g=model.mesh.geometry;counts.push(g.index.count/3);assert.ok(g.attributes.skinIndex&&g.attributes.normal&&g.attributes.uv);}
  assert.ok(counts[0]<6500&&counts[1]<15000&&counts[2]<33012,counts.join(','));assert.ok(counts[0]<counts[1]&&counts[1]<counts[2]);
  for(let i=0;i<30;i++){const m=newRider('pack-'+i);studio.setDetail(m,100,1);assert.equal(m.mesh.geometry,model.mesh.geometry);let draws=0;m.root.traverse(n=>{if(n.isMesh)draws++});assert.equal(draws,1);}
});
test('cleat stays on rotating pedal, glove on steered hood, two-link leg has invariant lengths',()=>{
  const m=newRider('actor'),v=new T.Vector3(),v2=new T.Vector3();
  for(let i=0;i<=24;i++) {const p=i*Math.PI/12; m.crankArm.rotation.x=p;m.riderBody.position.y=.008*Math.sin(p);m.riderBody.rotation.z=.012*Math.sin(p);m.steering.rotation.y=.07*Math.cos(p);studio.poseLegs(m,p);studio.poseArms(m);m.root.updateMatrixWorld(true);
    for(const l of m.legs){v.set(l.side*.104,l.side*.165,0);m.crankArm.localToWorld(v);assert.ok(v.distanceTo(l.shoe.getWorldPosition(v2))<.00001);assert.ok(Math.abs(l.hip.distanceTo(l.kneeTarget)-.392)<.00001);assert.ok(Math.abs(l.ankle.distanceTo(l.kneeTarget)-.379)<.00001);}
    for(const a of m.arms){v.set(a.side*.22,.035,.075);m.steering.localToWorld(v);assert.ok(v.distanceTo(a.glove.getWorldPosition(v2))<.00001);}
  }assert.deepEqual(m.wheels.map(w=>[w.position.y,w.position.z]),[[.355,-.455],[.355,.635]]);
});
test('peloton identities deterministic and varied; changing kit preserves rider and rig',()=>{const m=newRider('ai-7'),k=m.identity.key,b=m.mesh.skeleton;assert.equal(newRider('ai-7').identity.key,k);assert.ok(new Set(Array.from({length:29},(_,i)=>newRider('race-field-'+i).identity.key)).size>=6);studio.setKit(m,{...spec,id:'b',base:'#33aa55'});assert.equal(m.identity.key,k);assert.equal(m.mesh.skeleton,b);});
test('online rider cache keeps visible actors and releases older hidden rigs without leaking their shadows',async()=>{const {pruneRiderCache}=await import('../assets/rider-studio.js');const entries=new Map(Array.from({length:75},(_,n)=>[String(n),{root:{visible:true},lastSeen:n*1000}]));const visible=new Set(['0','1','74']),freed=[];pruneRiderCache(entries,visible,75000,m=>freed.push(m));assert.ok(entries.size<=64&&freed.length>=11);assert.ok(entries.has('0')&&entries.has('1')&&entries.has('74'));assert.equal(entries.get('60').root.visible,false);assert.equal(new Set(freed).size,freed.length);pruneRiderCache(entries,new Set(),150000,m=>freed.push(m));assert.equal(entries.size,0);assert.equal(freed.length,75);});
test('back of the bib stays under the jersey hem without a flickering black edge',()=>{
 const m=newRider('hem');studio.setDetail(m,100,0);const a=m.mesh.geometry.attributes,bib=[],hem=[];
 for(let i=0;i<a.position.count;i++){if(a.skinIndex.getX(i)!==1||Math.abs(a.uv.getX(i)-.5)>1e-5)continue;
 const p=[a.position.getY(i),a.position.getZ(i)];if(a.paintRole.getX(i)===2)bib.push(p);if(a.textile.getX(i)===1&&a.uv.getY(i)<1e-5)hem.push(p);}
 assert.equal(hem.length,1);const [y,z]=hem[0];bib.sort((a,b)=>a[0]-b[0]);const row=bib.findIndex(p=>p[0]>=y);assert.ok(row>0);const [lo,hi]=[bib[row-1],bib[row]],bibZ=lo[1]+(hi[1]-lo[1])*(y-lo[0])/(hi[0]-lo[0]);assert.ok(bibZ-z>=.006,`hem clearance ${bibZ-z} m`);
});

test('saddle pivot stays planted and both hands and shoes track a complete pedal cycle',()=>{
  const m=newRider('cycle'),pivot=new T.Vector3(),v=new T.Vector3();
  const lowKey=m.mesh.material.customProgramCacheKey();
  studio.setDetail(m,100,2);
  assert.notEqual(m.mesh.material.customProgramCacheKey(),lowKey);
  for(const a of Object.values(m.mesh.geometry.attributes))assert.ok(a.array.every(Number.isFinite));
  for(let i=0;i<120;i++){
    const phase=i*Math.PI/60;
    m.crankArm.rotation.x=phase;
    m.steering.rotation.y=.075*Math.cos(phase);
    studio.poseTorso(m,phase,1);
    studio.poseLegs(m,phase);
    studio.poseArms(m);
    m.root.updateMatrixWorld(true);
    m.riderBody.localToWorld(pivot.set(0,.98,-.27));
    assert.ok(Math.hypot(pivot.x,pivot.y-.98,pivot.z+.27)<.00301);
    for(const l of m.legs){
      m.crankArm.localToWorld(v.set(l.side*.104,l.side*.165,0));
      assert.ok(v.distanceTo(l.shoe.position)<1e-6);
      assert.ok(Math.abs(l.ankle.distanceTo(l.kneeTarget)-.379)<1e-6);
    }
    for(const a of m.arms){
      m.steering.localToWorld(v.set(a.side*.22,.035,.075));
      assert.ok(v.distanceTo(a.glove.position)<1e-6);
    }
  }
  studio.setDetail(m,30,1);
  assert.equal(m.mesh.material.customProgramCacheKey(),lowKey);
});
