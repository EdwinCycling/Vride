import test from 'node:test';import assert from 'node:assert/strict';
import * as T from '../assets/vendor/three/0.160.0/build/three.module.js';
import {createVillageKit,squareFurnitureLayout} from '../assets/landscape-objects/village-kit.mjs';
import {borderlandsHamletFountainLayout} from '../assets/ride-settlement-kit.js';
const square={kind:'square',w:6,d:6,x:0,z:0,y:20,yaw:0};
const site={id:'tuesday-border-route',style:'borderlands',type:'hamlet',fraction:.09,objects:[square],yard:{paths:[{kind:'court',sections:[[{x:-1,z:2.9},{x:0,z:2.9},{x:1,z:2.9}],[{x:-1,z:3.4},{x:0,z:3.4},{x:1,z:3.4}]]}],plants:[],fences:[]}};
test('optional one exact authored platform fountain retains original furniture, rotates away from full walking lane, never covers other structures or paths',()=>{
 const base=squareFurnitureLayout(6,6),layout=borderlandsHamletFountainLayout(site,square);assert.equal(base.length,2);assert.equal(layout.length,3);assert.deepEqual(layout.slice(0,2),base);const f=layout[2];assert.equal(f.kind,'fountain');assert.equal(f.rotationY,-Math.PI/2);assert(f.x-f.width/2>=1.15);assert(f.x+f.width/2+.1<=2.94);assert(f.z+f.depth/2+.1<=2.94);assert(f.z-f.depth/2>base[1].z+base[1].depth/2+.2);
 for(const mod of [{type:'village'},{fraction:.49},{id:'other'},{yard:null},{yard:{...site.yard,plants:[{x:2.1,z:1.6}]}},{yard:{...site.yard,fences:[{x:2.8,z:1.4}]}},{yard:{...site.yard,paths:[{kind:'court',sections:[[{x:2,z:0}],[{x:2,z:3}]]}]}}])assert.deepEqual(borderlandsHamletFountainLayout({...site,...mod},square),base);
 assert.equal(squareFurnitureLayout(5.7,6,{fountain:true}).filter(x=>x.kind==='fountain').length,0);
});
test('actual shared model extent including water ripples fits rotated reservation and full slab, exact grounded base',()=>{
 const layout=borderlandsHamletFountainLayout(site,square),f=layout[2],kit=createVillageKit(T),model=kit.make('fountain',2);model.position.set(f.x,f.y,f.z);model.rotation.y=f.rotationY;
 for(const t of [0,.5,1.3,2.1]){model.userData.update(t);const b=new T.Box3().setFromObject(model);assert(Math.abs(b.min.y-.085)<.001);assert(b.min.x>=1.15&&b.max.x<=2.94&&b.min.z>=-2.94&&b.max.z<=2.94);assert(b.min.z>layout[1].z+layout[1].depth/2+.2);}
 const first=model.children.map(o=>o.scale.x);model.userData.update(2.5);assert.notDeepEqual(model.children.map(o=>o.scale.x),first);kit.dispose();
});
