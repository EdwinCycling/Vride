import {readFile,writeFile}from'node:fs/promises';import * as THREE from '../assets/vendor/three/0.160.0/build/three.module.js';import {makeCoastalSourceRibbonWindow}from'../assets/coastal-source-ribbon-review.mjs';import{mountCoastalSourceReviewContext}from'../assets/coastal-source-context-review.mjs';
const a=JSON.parse(await readFile(new URL('../docs/research/coast-routewide-source-HOLD-20261226/coast-source-ribbon-window-r2-HOLD.json',import.meta.url)));const src=JSON.parse(await readFile(process.argv[2]));const out=[];
for(const s of a.sections){
 const p=makeCoastalSourceRibbonWindow(a,s.key),scene=new THREE.Scene(),m=mountCoastalSourceReviewContext(THREE,scene,p,src);
 const target=s.key.startsWith('westland')?3150:30790,station=p.stations.stationAtRow((target-s.sourceStationStart)*2),center=p.sampleAtStation(station,0);
 const tris=[],norms=[],col=[],kind=[],views=[];
 for(const mesh of m.group.children){
  const g=mesh.geometry,pos=g.attributes.position.array,colors=g.attributes.color?.array,normal=g.attributes.normal?.array,ids=g.index?.array??null,n=ids?.length??g.attributes.position.count;
  const c=mesh.name==='Exact bounded source cycleway'?1:mesh.name==='Same source shoulder sampler'?2:mesh.isInstancedMesh?3:0;
  const mat=new THREE.Matrix4(),normalMat=new THREE.Matrix3(),temp=new THREE.Vector3(),vec=new THREE.Vector3();
  for(let k=0;k<(mesh.isInstancedMesh?mesh.count:1);k++){
   if(mesh.isInstancedMesh){mesh.getMatrixAt(k,mat);normalMat.getNormalMatrix(mat);if(Math.hypot(mat.elements[12]-center.x,mat.elements[14]-center.z)>170)continue;}
   for(let i=0;i<n;i+=3){const v=[0,1,2].map(j=>(ids?ids[i+j]:i+j)*3);
    const points=v.map(j=>{if(!mesh.isInstancedMesh)return [pos[j],pos[j+1],pos[j+2]];return temp.set(pos[j],pos[j+1],pos[j+2]).applyMatrix4(mat).toArray();});
    const cx=(points[0][0]+points[1][0]+points[2][0])/3,cz=(points[0][2]+points[1][2]+points[2][2])/3;
    if(Math.hypot(cx-center.x,cz-center.z)>170)continue;
    for(const a of points)tris.push(...a);
    if(normal){const mean=[0,0,0];for(const j of v){vec.set(normal[j],normal[j+1],normal[j+2]);if(mesh.isInstancedMesh)vec.applyMatrix3(normalMat);vec.normalize();for(let z=0;z<3;z++)mean[z]+=vec.getComponent(z);}const len=Math.hypot(...mean)||1;norms.push(...mean.map(x=>x/len));}else norms.push(0,1,0);
    if(colors){for(let z=0;z<3;z++)col.push(Math.max(0,Math.min(255,Math.round((colors[v[0]+z]+colors[v[1]+z]+colors[v[2]+z])/3*255))));}else col.push(119,120,119);
    kind.push(c);
   }
  }
 }
 for(const reverse of [false,true])for(const offset of [-2,0,2]){
  const d=(reverse?p.exactDistance-station:station)+offset,q=p.sampleAtStation(d,0,{reverse}),look=p.sampleAtStation(d+18,0,{reverse});views.push({reverse,offset,station:d,cam:[q.x,q.y+1.65,q.z],look:[look.x,look.y+1.45,look.z],grade:q.gradePct});
 }
 out.push({key:s.key,stats:m.stats,trianglesF32:Buffer.from(Float32Array.from(tris).buffer).toString('base64'),normalsF32:Buffer.from(Float32Array.from(norms).buffer).toString('base64'),colorsU8:Buffer.from(Uint8Array.from(col)).toString('base64'),kindU8:Buffer.from(Uint8Array.from(kind)).toString('base64'),views});console.log(s.key,'actual mounted mesh frame triangles',kind.length);m.dispose();
}
await writeFile(process.argv[3],JSON.stringify(out));
