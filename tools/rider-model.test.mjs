import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as T from '../assets/vendor/three/0.160.0/build/three.module.js';
import { createRiderStudio } from '../assets/rider-studio.js';
// Check the actual baked bottle vertices; no separate bottle draw is needed by the new rig.
const ride=readFileSync(new URL('../ride.html',import.meta.url),'utf8');
const kitIds=[...ride.matchAll(/\{id:'([^']+)', name:'[^']+', base:'([^']+)', accent:'([^']+)', shorts:'([^']+)'\}/g)].map(([,id,base,accent,shorts])=>({id,base,accent,shorts}));
test('rider bottles sit inside the frame and follow the seat tube in every kit and detail tier',()=>{
 const TUBE=new T.Vector3(0,.845-.43,-.205+.045).normalize(),studio=createRiderStudio(T);assert.equal(kitIds.length,6);
 for(const kit of kitIds)for(const d of [15,55,100]){const m=studio.create('bottle-'+kit.id,kit);studio.setDetail(m,d,0);const g=m.mesh.geometry,p=g.attributes.position,{start,end,ringSize}=g.userData.bottle;
 const centerAt=offset=>{const out=new T.Vector3();for(let i=0;i<ringSize-1;i++)out.add(new T.Vector3().fromBufferAttribute(p,offset+i));return out.divideScalar(ringSize-1);};
 const foot=centerAt(start),top=centerAt(end-ringSize),axis=top.clone().sub(foot).normalize(),center=top.clone().lerp(foot,.5);
 assert.ok(Math.abs(center.x)<.005);assert.ok(axis.dot(TUBE)>.999);assert.ok(center.y>.53&&center.y<.745);
 const tubeZ=-.045+(center.y-.43)*TUBE.z/TUBE.y;assert.ok(center.z>tubeZ+.04&&center.z<tubeZ+.09);
 }});
