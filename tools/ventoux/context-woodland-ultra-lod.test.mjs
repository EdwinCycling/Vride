import {test} from 'node:test';import assert from 'node:assert/strict';
import * as T from '../../assets/vendor/three/0.160.0/build/three.module.js';
import * as lod from '../../assets/landscape-objects/context-woodland-lod.mjs';
import {addContextWoodland,updateContextWoodland} from '../../assets/ventoux-runtime/context-woodland.mjs';
const view=(x,y,z,look,px=640,fov=62)=>{const camera=new T.PerspectiveCamera(fov,1.6,.25,140000);camera.position.set(x,y,z);camera.lookAt(...look);camera.updateMatrixWorld(true);return lod.contextWoodlandView(camera,px*1.6,px);};
const tris=o=>(o.geometry.index?.count??o.geometry.attributes.position.count)/3;
test('projected-size gate fails closed, uses nearest box depth and real pixel resolution',()=>{
 assert.equal(typeof lod.contextWoodlandView,'function');assert.equal(typeof lod.contextProjectedCrownError,'function');
 const box={minX:-20,maxX:20,minY:580,maxY:620,minZ:-30000,maxZ:-28000},a=view(0,600,0,[0,600,-1]),b=view(0,600,0,[0,600,-1],2160);
 const lo=lod.contextProjectedCrownError(box,5,a),hi=lod.contextProjectedCrownError(box,5,b);assert.ok(lo>0&&lo<.3);assert.ok(hi>lo*3.3);assert.equal(lod.contextProjectedCrownError(box,5,null),Infinity);assert.equal(lod.contextProjectedCrownError(box,5,view(0,600,0,[0,600,1])),Infinity);
 const nearer={...box,maxZ:-10};assert.ok(lod.contextProjectedCrownError(nearer,5,a)>10);
});
test('ultra crown screen-error hysteresis prevents repeated threshold toggles',()=>{
 assert.equal(typeof lod.contextUltraCrownLod,'function');let state=false;
 for(const [px,expected] of [[.301,false],[.299,true],[.32,true],[.301,true],[.399,true],[.401,false],[.31,false],[.299,true],[Infinity,false]]){state=lod.contextUltraCrownLod(px,state);assert.equal(state,expected);}
});
test('actual far crown proxy uses eight closed triangles, preserves poses, tints, stems and restores exact near/far geometry and bounds',()=>{
 const scene=new T.Group();const cells=addContextWoodland(T,scene,{x0:4000,z0:-5000,x1:6000,z1:-3000,origin:[874512,6338521],tileKeys:new Set(),groundAt:()=>({height:600,dx:.1,dz:0})});assert.ok(cells.length>0);
 const original=cells.map(c=>({leaves:c.leaves.geometry,trunks:c.trunks.geometry,count:c.leaves.count,mat:c.leaves.material,matrices:Array.from(c.leaves.instanceMatrix.array),stemMatrices:Array.from(c.trunks.instanceMatrix.array),colors:Array.from(c.leaves.instanceColor.array),sphere:c.leaves.boundingSphere.clone()}));
 updateContextWoodland(cells,5000,35000,100,view(5000,600,35000,[5000,600,-4000]));for(const [i,c] of cells.entries()){const o=original[i];assert.equal(c.lod,'far');assert.equal(c.ultra,true);assert.equal(tris(c.leaves),8);assert.equal(tris(c.trunks),6);assert.ok(c.trunks.visible);assert.equal(c.leaves.count,o.count);assert.equal(c.leaves.material,o.mat);assert.deepEqual(Array.from(c.leaves.instanceMatrix.array),o.matrices);assert.deepEqual(Array.from(c.trunks.instanceMatrix.array),o.stemMatrices);assert.deepEqual(Array.from(c.leaves.instanceColor.array),o.colors);assert.ok(c.leaves.boundingSphere.radius>=o.sphere.radius);assert.ok(c.leaves.boundingSphere.center.equals(o.sphere.center));}
 updateContextWoodland(cells,5000,35000,100,null,false);for(const [i,c] of cells.entries()){assert.equal(c.ultra,false);assert.equal(tris(c.leaves),20);assert.equal(tris(c.trunks),6);assert.ok(c.leaves.boundingSphere.equals(original[i].sphere));}
 const target=cells[0],x=(target.bounds.minX+target.bounds.maxX)/2,z=(target.bounds.minZ+target.bounds.maxZ)/2;updateContextWoodland(cells,x,z,100,view(x,602,z,[x,602,z-1]));assert.equal(target.lod,'near');assert.equal(target.ultra,false);assert.equal(target.leaves.geometry,original[0].leaves);assert.equal(target.trunks.geometry,original[0].trunks);assert.ok(target.leaves.boundingSphere.equals(original[0].sphere));
});
test('closed proxy geometry satisfies conservative outer-radius and inner-radius deviation proof',()=>{
 const scene=new T.Group();const cells=addContextWoodland(T,scene,{x0:4000,z0:-5000,x1:6000,z1:-3000,origin:[874512,6338521],tileKeys:new Set(),groundAt:()=>({height:600,dx:.1,dz:0})});
 const g=cells[0].geometry,analyze=geom=>{const p=geom.attributes.position,verts=new Set(),edges=new Map(),a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3(),n=new T.Vector3(),side=new T.Vector3();let inner=Infinity,outer=0,area=0;const key=v=>[v.x,v.y,v.z].map(x=>Math.round(x*1e6)).join(',');for(let i=0;i<p.count;i+=3){a.fromBufferAttribute(p,i);b.fromBufferAttribute(p,i+1);c.fromBufferAttribute(p,i+2);const ids=[key(a),key(b),key(c)];ids.forEach(x=>verts.add(x));for(let j=0;j<3;j++){const e=[ids[j],ids[(j+1)%3]].sort().join('/');edges.set(e,(edges.get(e)??0)+1);}n.subVectors(b,a).cross(side.subVectors(c,a));area+=n.length()/2;n.normalize();inner=Math.min(inner,Math.abs(n.dot(a)));outer=Math.max(outer,a.length(),b.length(),c.length());}return {inner,outer,area,verts:verts.size,edges:[...edges.values()]};};
 const old=analyze(g.farCrown),proxy=analyze(g.ultraCrown);assert.equal(proxy.verts,6);assert.equal(proxy.edges.length,12);assert.ok(proxy.edges.every(n=>n===2));assert.ok(proxy.outer<1.27);assert.ok(Math.max(old.outer-proxy.inner,proxy.outer-old.inner)<lod.CONTEXT_ULTRA_CROWN_ERROR);assert.ok(proxy.area/old.area>.95&&proxy.area/old.area<1.08); // mean canopy coverage retained, not an undersized octahedron
});
