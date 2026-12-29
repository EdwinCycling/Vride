import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../assets/vendor/three/0.160.0/build/three.module.js';
import {lifeSites,planLife,createRouteLife,makeBrook} from '../assets/landscape-objects/route-life.mjs';
test('designs and animated parts stay inside measured envelopes',()=>{
 const kit=createRouteLife(T);
 for(const [kind,[,w,d,h]] of Object.entries(lifeSites))for(let i=0;i<4;i++){
   const o=kit.make(kind,i);
   assert.equal(o.children[0].geometry,kit.make(kind,i).children[0].geometry);
   for(const t of [0,.5,1,1.5,2,3]){
     o.userData.update(t,t/2,t*2);
     const b=new T.Box3().setFromObject(o,true);
     assert.ok(Math.abs(b.min.y)<.001,kind+i);
     for(const p of [b.min,b.max])assert.ok(Math.abs(p.x)<w/2&&Math.abs(p.z)<d/2&&p.y<h,kind+i);
   }
 }
 kit.dispose();
});
const site={place:'cross',kind:'briefing',x:0,z:0,station:50,side:1,width:5,height:4,depth:3,clear:true,grounded:true,visible:true,relief:0,fenced:true,special:true};
test('briefing requires explicit invitation, barriers and only one appearance',()=>{
 for(const bad of [{special:false},{fenced:false},{visible:false},{grounded:undefined},{x:NaN},{width:1},{clear:false},{place:'trail'}])
   assert.equal(planLife('A',[{...site,...bad}]).length,0);
 assert.equal(planLife('A',[site,{...site,station:100000,x:500}]).length,1);
});
test('world-space clearance across hairpins, stable variants and two bridge banks',()=>{
 const a={...site,place:'forest',kind:'stump'},b={...a,x:1,station:600},c={...a,x:50,station:990};
 const plan=planLife('A',[a,b,c]);
 assert.equal(plan.length,2);
 assert.notEqual(plan[0].variant,plan[1].variant);
 assert.deepEqual(plan,planLife('A',[c,b,a]));
 const bridge={...site,kind:'footbridge',place:'stream'};
 assert.equal(planLife('A',[bridge]).length,0);
 assert.equal(planLife('A',[{...bridge,banks:true}]).length,1);
});
test('stream motion is bounded and repeatable',()=>{
 const o=makeBrook(T,3.8,8),p=o.geometry.attributes.position;
 o.userData.update(0);const a=p.array.slice();
 o.userData.update(1);assert.notDeepEqual(a,p.array);
 for(let i=0;i<p.count;i++)assert.ok(Math.abs(p.getY(i))<.014);
 o.userData.update(0);assert.deepEqual(a,p.array);o.userData.release();
});
