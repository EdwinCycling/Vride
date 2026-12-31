import {test} from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {runInNewContext} from 'node:vm';
import * as T from '../assets/vendor/three/0.160.0/build/three.module.js';
import {WORLD_MAP_GRAPH,selectWorldExpeditionGraph} from '../assets/world-map-graph.js';import {buildWorldRouteGeometry} from '../assets/world-route-geometry.js';import {createWorldRoadLayout,createWorldRideSurface} from '../assets/ride-surface.js';import {createElevationProfileSampler} from '../assets/world-route-runtime.js';import {createFjord} from '../assets/fjord-scene.mjs';import {groundRibbon,expeditionRibbonGround} from '../assets/expedition-scene.mjs';import {floraLibrary} from '../assets/flora-library.mjs';import {FJORD_TREE_CONTACT_SITES,FJORD_TREE_CONTACT_BOUNDS,createFjordTreeContact} from '../assets/fjord-tree-contact.mjs';
const graph=buildWorldRouteGeometry(selectWorldExpeditionGraph(WORLD_MAP_GRAPH,new Set(['fjord-frost']))),html=readFileSync(new URL('../ride.html',import.meta.url),'utf8'),harmonize=html.slice(html.indexOf('function harmonizeWorldRouteElevations('),html.indexOf('let createWorldRoadSeamClipper'));runInNewContext(harmonize+'\nharmonizeWorldRouteElevations(graph)',{graph});
const ids=['fjord-frost','fjord-frost-access'],profiles=new Map(),h=(p,m)=>{if(!profiles.has(p))profiles.set(p,createElevationProfileSampler(p));return profiles.get(p)(m);};const layouts=new Map(ids.map(id=>[id,createWorldRoadLayout(graph.segments.find(e=>e.id===id),h)]));const surface=createWorldRideSurface(layouts),sample=m=>surface.sample({id:ids[0],ratio:((m%10000+10000)%10000)/10000,direction:1},0,{}),access=ratio=>surface.sample({id:ids[1],ratio,direction:1},0,{});
const ribbon=groundRibbon(T,sample,ids[0]).geometry,fullRibbon=expeditionRibbonGround(ribbon),boundedRibbon=expeditionRibbonGround(ribbon,24,FJORD_TREE_CONTACT_BOUNDS),old=createFjord(T,new T.Group(),sample,null,access);
// Actual emitted snow/rock/berm triangles. Unit fixture for the *underlying*
// world guard is below the actual ribbon; native meshH is independently gated.
const lower=(x,z)=>fullRibbon(x,z)-.35,parts=old.root.children.filter(o=>o.isMesh&&!o.isInstancedMesh).map(o=>{o.geometry.computeBoundingBox();return {b:o.geometry.boundingBox,ground:expeditionRibbonGround(o.geometry,12,FJORD_TREE_CONTACT_BOUNDS)};});
const top=(x,z)=>{let y=fullRibbon(x,z);for(const q of parts)if(x>=q.b.min.x&&x<=q.b.max.x&&z>=q.b.min.z&&z<=q.b.max.z){const v=q.ground(x,z);if(Number.isFinite(v)&&(!Number.isFinite(y)||v>y))y=v;}return y;};
const newer=createFjord(T,new T.Group(),sample,null,access,boundedRibbon,undefined,lower),treePools=r=>r.root.children.filter(o=>o.name.startsWith('Snow spruce')),matrix=new T.Matrix4(),before=new T.Matrix4(),after=new T.Matrix4(),v=new T.Vector3(),quat=new T.Quaternion(),sc=new T.Vector3(),tmp=new T.Vector3(),m=new T.Matrix4();
const bytes=readFileSync(new URL('../assets/flora-trees.bin',import.meta.url)),central=floraLibrary(T,bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength))(2);
const near=(a,b,tol=.001)=>assert.ok(Math.abs(a-b)<=tol,`${a} vs ${b}`),siteAt=(x,z)=>FJORD_TREE_CONTACT_SITES.find(s=>Math.hypot(s.x-x,s.z-z)<.003);
function clearIce(layer,x,z){const ice=layer.root.children.find(o=>o.name==='Frozen tarns');let min=Infinity;for(let j=0;j<ice.count;j++){ice.getMatrixAt(j,matrix);const inverse=matrix.clone().invert();tmp.set(x,matrix.elements[13],z).applyMatrix4(inverse);const d=Math.hypot(tmp.x,tmp.z);min=Math.min(min,d);assert.ok(d>=1.12,`tree overlaps actual frozen tarn (${d})`);}return min;}
test('bounded sampler is exactly the same actual source ribbon height; no change to unrelated expeditions',()=>{for(const s of FJORD_TREE_CONTACT_SITES)for(let dx=-3;dx<=3;dx+=.3)for(let dz=-3;dz<=3;dz+=.3)near(boundedRibbon(s.x+dx,s.z+dz),fullRibbon(s.x+dx,s.z+dz),1e-8);});
test('seven existing source owner matrices keep XZ/rotation/scale, actual fallback and central branches clear real snow and frozen tarns',()=>{
 let total=0,minCentral=Infinity,minFallback=Infinity,minIce=Infinity;
 for(const detail of [20,40,65,85,100]){
  old.update(3360,0,detail);newer.update(3360,0,detail);let changed=0;
  const a=treePools(old),b=treePools(newer);for(let i=0;i<3;i++){assert.equal(a[i].count,b[i].count);for(let j=0;j<a[i].count;j++){
   a[i].getMatrixAt(j,before);b[i].getMatrixAt(j,after);const aa=before.elements,bb=after.elements;
   if(aa[13]===bb[13]){assert.deepEqual(aa,bb);continue;}
   for(let k=0;k<16;k++)if(k!==13)assert.equal(aa[k],bb[k]);const s=siteAt(aa[12],aa[14]);assert.ok(s);assert.equal(i,2);changed++;total++;
   after.decompose(v,quat,sc);const x=v.x,z=v.z,y=top(x,z);near(v.y-.3*sc.x,y-.04,.001);assert.ok(bb[13]-aa[13]>.4);minIce=Math.min(minIce,clearIce(old,x,z));
   // Both actual models, same source x/z, yaw and scale; every crown vertex
   // and visible fallback bough vertex clears the actual rendered snow/cliff.
   const factor=sc.x*10.4/central.height;m.compose(new T.Vector3(x,y-.04,z),quat,new T.Vector3(factor,factor,factor));
   const p=central.crown.attributes.position;for(let k=0;k<p.count;k++){tmp.fromBufferAttribute(p,k).applyMatrix4(m);const gap=tmp.y-top(tmp.x,tmp.z);assert.ok(gap>=-.03);minCentral=Math.min(minCentral,gap);}
   const fp=b[i].geometry.attributes.position;for(let k=0;k<fp.count;k++){if(fp.getY(k)<.4)continue;tmp.fromBufferAttribute(fp,k).applyMatrix4(after);const gap=tmp.y-top(tmp.x,tmp.z);assert.ok(gap>=-.03);minFallback=Math.min(minFallback,gap);}
  }}assert.equal(changed,detail===20?0:detail===40?1:7,`detail ${detail}`);
 }
 assert.equal(total,22);const audit=newer.treeContactAudit();assert.equal(audit.filter(a=>a.contact).length,7);assert.ok(audit.every(a=>a.contact?.samples>100));assert.ok(minCentral>.60&&minFallback>.06&&minIce>=1.12);console.log({unique:7,actualLODInstances:total,minCentral,minFallback,minIce,sourceLift:audit.map(a=>[a.station,a.contact.ground-a.contact.sourceY])});
});
test('actual source snow and higher existing world substrate fail closed; no other root or geometry modified',()=>{
 const denied=createFjord(T,new T.Group(),sample,null,access,boundedRibbon,undefined,(x,z)=>top(x,z)+.2);old.update(3360,0,85);denied.update(3360,0,85);const a=treePools(old),b=treePools(denied);for(let i=0;i<3;i++){assert.equal(a[i].count,b[i].count);for(let j=0;j<a[i].count;j++){a[i].getMatrixAt(j,before);b[i].getMatrixAt(j,after);assert.deepEqual(before.elements,after.elements);}}assert.equal(denied.treeContactAudit().filter(a=>a.contact).length,0);
 const other=createFjordTreeContact({groundAt:boundedRibbon,groundSurface:lower,staticMeshes:[],clearance:()=>100});assert.equal(other.resolve(0,0,0,1,2),null);assert.equal(other.resolve(FJORD_TREE_CONTACT_SITES[0].x,FJORD_TREE_CONTACT_SITES[0].z,0,FJORD_TREE_CONTACT_SITES[0].scale,1),null);
});
