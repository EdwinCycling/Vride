import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import * as T from '../assets/vendor/three/0.160.0/build/three.module.js';
import {regionalFieldMarginSourceIdentity} from '../assets/regional-woodland.mjs';
import {addLandscapeMeshes} from '../assets/world-landscape-art.js';
import {makeRegionalMarginComponentRecord} from '../assets/landscape-objects/placement-margin-source-witness.mjs';
// Exact row from actual .26 native source trace (not a synthetic flat placement).
const row={kind:'hedge',x:9380.55828618397,y:64.7073161766774,z:4997.3088945404015,scale:.8788411932392045,rot:2.625735902022718,biome:'flanders',radius:1.3622038495207671,edge:'tuesday-flanders-route',group:'tuesday-flanders-route:21',station:8862.229003465176,rank:.393418779829517};
const noop=()=>{},canvas=()=>[{},new Proxy({},{get:(o,k)=>o[k]??noop})];
const digestGeometry=async ({positions,indices})=>{const h=createHash('sha256');h.update(JSON.stringify([positions.constructor.name,positions.length,indices?.constructor.name??null,indices?.length??0])+'\n');h.update(Buffer.from(positions.buffer,positions.byteOffset,positions.byteLength));if(indices)h.update(Buffer.from(indices.buffer,indices.byteOffset,indices.byteLength));return h.digest('hex');};
test('legacy exact source row resolves seeded edge/patch/sample, not accepted-array or renderer ID',()=>{
 const id=regionalFieldMarginSourceIdentity(row);
 assert.deepEqual(id,{ownerId:'["regional-field-margin","tuesday-flanders-route",-1211298520,21,1]',edge:'tuesday-flanders-route',seed:-1211298520,patch:21,sample:1,station:8862.229003465176});
 assert.equal(regionalFieldMarginSourceIdentity({...row,station:row.station+.001}),null);
 assert.equal(regionalFieldMarginSourceIdentity({...row,scale:row.scale+.001}),null);
});
test('actual shared model emits 31 exact pre-cull component transforms and stable SHA records',async()=>{
 const id=regionalFieldMarginSourceIdentity(row).ownerId,expected=[],observed=[],scene=new T.Scene(),oldScene=new T.Scene();
 const plain=addLandscapeMeshes(T,oldScene,[row],canvas,100);
 const traced=addLandscapeMeshes(T,scene,[row],canvas,100,null,{ownerIdFor:()=>id,expected:a=>expected.push(a),observed:a=>observed.push(a)});
 const e=await Promise.all(expected.map(a=>makeRegionalMarginComponentRecord(T,a,digestGeometry))),o=await Promise.all(observed.map(a=>makeRegionalMarginComponentRecord(T,a,digestGeometry)));
 assert.equal(e.length,31);assert.deepEqual(e,o);assert.equal(new Set(e.map(r=>r.ownerId)).size,31);
 assert.deepEqual([...new Set(e.map(r=>r.shapeDigest))],['16c84bfd6c76c0806ed68184f34520a902f4639e72d41f2f2478191d02434303','6c2d92945ca7492ce85ebfecf06f20cf2781c3ddc1c8d6679e16cb7d5bb85817']);
 assert.ok(e.every(r=>r.sourceOwnerId===id&&r.reservations.length===0&&r.reservationMode==='geometry-obstacle-only'));
 assert.equal(plain.length,traced.length);
 const plainBounds=[];
 plain.forEach((m,i)=>{assert.deepEqual(m.instanceMatrix.array,traced[i].instanceMatrix.array);
  m.geometry.computeBoundingBox();for(let j=0;j<m.count;j++){const matrix=new T.Matrix4();m.getMatrixAt(j,matrix);
  const b=m.geometry.boundingBox.clone().applyMatrix4(matrix);plainBounds.push({matrix:matrix.toArray(),bounds:{minX:b.min.x,maxX:b.max.x,minZ:b.min.z,maxZ:b.max.z},obstacleBounds:{minY:b.min.y,maxY:b.max.y}});}});
 assert.deepEqual(e.map(({matrix,bounds,obstacleBounds})=>({matrix,bounds,obstacleBounds})),plainBounds);
});
