import test from 'node:test';
import assert from 'node:assert/strict';
import {T} from '../assets/landscape-objects/herriot/workshop.mjs';
import {ObjectIndex} from '../assets/landscape-objects/placement-engine.mjs';
import {createStradeKit,planStradeRows,sienaSetts} from '../assets/landscape-objects/strade-kit.mjs';
import {createSienaCampoStudy} from '../assets/landscape-objects/siena-campo-kit.mjs';
const kit=createStradeKit();
test.after(()=>kit.dispose());
for(const opening of [4,6])test('clear portal '+opening,()=>{
  const spec={kind:'porta',id:'portal'+opening,opening,width:14,height:9,depth:3,rise:1.55,spring:3.9};
  const a=kit.make(spec),b=kit.make(spec,'far');
  assert.deepEqual(a.userData.collisions,b.userData.collisions);
  for(const g of [a,b]){
    for(const x of [-1,0,1,opening/2+1]){
      const ray=new T.Raycaster(new T.Vector3(x,2,10),new T.Vector3(0,0,-1));
      assert.equal(ray.intersectObject(g).length===0,Math.abs(x)<opening/2);
    }
    assert.ok(g.userData.collisions.every(p=>p.y-p.height/2>3||Math.abs(p.x)-p.width/2>=opening/2));
  }
  assert.throws(()=>kit.make({...spec,height:undefined}));
});
test('two levels preserve collision and seed',()=>{
  for(const kind of ['facade','casale','barn','yardGate','olive','vine']){
    const s={id:kind,kind,opening:5,door:0,width:4,depth:4,height:8,grade:x=>x*.11,
      ring:[[-5,0],[5,0],[5,-7],[-5,-7]]};
    const a=kit.make(s),b=kit.make(s,'far');
    assert.deepEqual(a.userData.collisions,b.userData.collisions);
    assert.equal(a.userData.seed,b.userData.seed);
    for(const g of [a,b])assert.ok(new T.Box3().setFromObject(g).getSize(new T.Vector3()).toArray().every(Number.isFinite));
  }
});
test('sloped paving follows every sample including crossfall',()=>{
  const g=sienaSetts((s,u)=>[u,.15*s+.04*u,s],16,5),p=g.attributes.position;
  for(let i=0;i<p.count;i++)assert.ok(Math.abs(p.getY(i)-p.getZ(i)*.15-p.getX(i)*.04-.006)<1e-5);
  g.dispose();
});
test('bay clipping and exclusion of roads, holes and duplicate placement',()=>{
  const env={index:new ObjectIndex(),ground:()=>0,water:()=>false,roadDistance:()=>3,obstacleAt:()=>false};
  const parcel={id:'p',kind:'vine',center:{x:0,z:0},rows:1,bays:3,spacing:2,yaw:0,containsBox:b=>b.x>=0};
  const land={at:x=>({id:'p',kind:Math.abs(x)<.1?'water':'vineyard'})};
  const p=planStradeRows(parcel,land,env);
  assert.equal(p.items.length,1);assert.equal(p.rejections.length,2);
  assert.equal(planStradeRows(parcel,land,env).items.length,0);
  assert.equal(planStradeRows(parcel,land,{...env,index:new ObjectIndex(),roadDistance:()=>0}).items.length,0);
});
test('Campo LOD retains skyline and volume metadata',()=>{
  const a=createSienaCampoStudy(T),b=createSienaCampoStudy(T,'far');
  assert.deepEqual(a.group.userData.collisions,b.group.userData.collisions);
  const count=o=>o.group.children.reduce((sum,c)=>sum+(c.count??1),0);
  assert.ok(count(a)>count(b));
  for(const o of [a,b]){
    assert.ok(new T.Box3().setFromObject(o.group).max.y>102);o.dispose();
  }
});

test('gate reserves both side walls atomically, never the road',async()=>{
  const {reserveStradeGate}=await import('../assets/landscape-objects/strade-kit.mjs');
  const spec={kind:'porta',id:'portal',opening:6,width:14,height:9,depth:3,rise:1.55,spring:3.9,
    source:{verified:true,url:'fixture',date:'fixture',license:'fixture'}};
  const env={index:new ObjectIndex(),ground:()=>0,water:()=>false,roadDistance:x=>Math.abs(x)-1.4,obstacleAt:x=>x>4};
  const c={verified:true,left:-2,right:2,top:3,depth:4,sight:[{x:0,y:2,z:20},{x:0,y:2,z:40}]};
  const place=()=>reserveStradeGate(spec,{x:0,z:0,yaw:0},env,c);
  assert.equal(place().ok,false);assert.equal(env.index.items.length,0);
  env.obstacleAt=()=>false;
  assert.equal(place().ok,true);assert.equal(env.index.items.length,2);
  assert.equal(env.index.conflict({x:0,z:0,width:4,depth:20,yaw:0}),null);
});
