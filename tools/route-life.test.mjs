import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../assets/vendor/three/0.160.0/build/three.module.js';
import {lifeSites,planLife,createRouteLife,makeBrook,applyOwnedBrookRipples} from '../assets/landscape-objects/route-life.mjs';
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

test('owned brook uses original geometry and material, stable shader uniform and near-only ripple clock',()=>{
 const material=new T.MeshStandardMaterial({color:0x436759,roughness:.48,metalness:.03,side:T.DoubleSide});
 const mesh=new T.Mesh(new T.PlaneGeometry(3,30,1,60),material),old=mesh.geometry.attributes.position.array.slice(),index=mesh.geometry.index.array.slice(),original=material.clone();
 let priorCalls=0;material.onBeforeCompile=()=>{priorCalls++};const initialKey=material.customProgramCacheKey();
 const hook=applyOwnedBrookRipples(T,material,{x:10,z:20}),shader={uniforms:{},vertexShader:'void main(){ #include <begin_vertex> }',fragmentShader:'void main(){ #include <color_fragment> #include <normal_fragment_maps> }'};
 material.onBeforeCompile(shader);assert.equal(priorCalls,1);assert.equal(shader.uniforms.uOwnedBrookActive.value,0);assert.equal(material.customProgramCacheKey(),initialKey+'|owned-brook-ripple-v1');
 assert.equal(material.color.getHex(),original.color.getHex());assert.equal(material.roughness,original.roughness);assert.equal(material.metalness,original.metalness);
 for(const [x,detail,expected] of [[10,85,true],[82,85,true],[96,85,false],[82,85,false],[75,85,true],[60,20,false],[40,20,true]]){
   const lastTime=hook.time;hook.update({x,z:20},x,detail);assert.equal(hook.active,expected);assert.equal(shader.uniforms.uOwnedBrookActive.value,+expected);assert.equal(hook.time,expected?x:lastTime);
 }
 assert.deepEqual(mesh.geometry.attributes.position.array,old);assert.deepEqual(mesh.geometry.index.array,index);assert.match(shader.fragmentShader,/wbGradient/);assert.match(shader.fragmentShader,/if\(uOwnedBrookActive>.5\)/);
 assert.throws(()=>applyOwnedBrookRipples(T,material,{x:NaN,z:0}),RangeError);
 mesh.geometry.dispose();material.dispose();original.dispose();
});