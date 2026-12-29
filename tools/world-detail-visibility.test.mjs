import test from 'node:test';
import assert from 'node:assert/strict';
import {createWorldDetailVisibility} from '../assets/world-detail-visibility.mjs';
const setup=()=>{const cut={x:100,y:200,z:112,set(x,y,z){Object.assign(this,{x,y,z});}},mesh={visible:true},center={x:100,z:200};return {cut,mesh,center,visibility:createWorldDetailVisibility(cut,112,50)};};
test('submerged overlay suppression invalidates in-flight terrain patches and clears only the overlay cut',async()=>{
 const {cut,mesh,center,visibility:v}=setup();const ticket=v.ticket();let finish;const result=new Promise(r=>{finish=r;}).then(()=>v.canCommit(ticket));
 v.setSuppressed(true,mesh);assert.equal(mesh.visible,false);assert.equal(cut.z,0);assert.equal(v.update(mesh,center,100,200),false);
 v.setSuppressed(true,mesh);v.setSuppressed(false,mesh);assert.equal(mesh.visible,false);finish();assert.equal(await result,false);
 assert.equal(v.update(mesh,center,105,205),true);assert.equal(mesh.visible,true);assert.equal(cut.z,112);assert.equal(v.canCommit(v.ticket()),true);
});
test('returning from underwater does not expose a stale faraway detail patch',()=>{
 const {cut,mesh,center,visibility:v}=setup();v.setSuppressed(true,mesh);v.setSuppressed(false,mesh);assert.equal(v.update(mesh,center,400,500),true);assert.equal(mesh.visible,false);assert.equal(cut.z,0);
 const newCenter={x:400,z:500};assert(v.canCommit(v.ticket()));v.show(mesh,newCenter);assert.equal(mesh.visible,true);assert.deepEqual([cut.x,cut.y,cut.z],[400,500,112]);
});
test('ordinary dry world updates preserve existing visibility and cut behaviour',()=>{
 const {cut,mesh,center,visibility:v}=setup();v.setSuppressed(false,mesh);assert(v.update(mesh,center,400,500));assert.equal(mesh.visible,true);assert.deepEqual([cut.x,cut.y,cut.z],[100,200,112]);const t=v.ticket();v.setSuppressed(false,mesh);assert(v.canCommit(t));v.show(mesh,{x:400,z:500});assert.equal(cut.z,112);
});
