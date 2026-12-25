import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as THREE from '../assets/vendor/three/0.160.0/build/three.module.js';
import {makeRoadIndex} from '../assets/world-roadbed.js';
import {buildTuscanViaducts} from '../assets/tuscan-connector-viaduct.mjs';
const upper='border-start-to-pienza-low',lower='border-finish-to-pienza-low';
const points=[...Array.from({length:161},(_,i)=>({x:-400+5*i,y:300+i*.05,z:0,tx:1,tz:0,kind:'gpx-connector',segmentId:upper,segmentProgressMeters:12400+5*i})),...Array.from({length:41},(_,i)=>({x:-160,y:275,z:-100+5*i,tx:0,tz:1,kind:'gpx-connector',segmentId:lower,segmentProgressMeters:6200+5*i})),...Array.from({length:41},(_,i)=>({x:290,y:275,z:-100+5*i,tx:0,tz:1,kind:'gpx-connector',segmentId:lower+'-other',segmentProgressMeters:6200+5*i}))];
const modules=()=>import('../assets/viaduct-surface.mjs');
const parts=['deck','piers','parapets'];
const luminance=(tile,u,v)=>{const a=(Math.floor(v*tile.size)*tile.size+Math.floor(u*tile.size))*4;return(tile.data[a]+tile.data[a+1]+tile.data[a+2])/3;};
test('procedural concrete and coping texture has repeatable weathering, visible joints, distinct material palettes and bounded size',async()=>{
 const {buildViaductSurfaceTexture,createViaductMaterials}=await modules();
 const textures=Object.fromEntries(parts.map(p=>[p,buildViaductSurfaceTexture(p)]));
 for(const part of parts){const tile=textures[part];assert.ok(tile.size<=256&&tile.size>=128);assert.equal(tile.data.length,tile.size*tile.size*4);assert.deepEqual(tile.data,buildViaductSurfaceTexture(part).data);assert.ok(luminance(tile,.01,.32)<luminance(tile,.22,.32)-12,part+' joint contrast');assert.ok(tile.data.every((x,i)=>i%4!==3||x===255));}
 assert.ok(luminance(textures.parapets,.22,.84)<luminance(textures.parapets,.22,.65)-8,'coping groove contrasts with rail panel');
 assert.notDeepEqual(textures.piers.data,textures.deck.data);
 const mats=createViaductMaterials(THREE);for(const p of parts){assert.ok(mats[p].map.isDataTexture);assert.equal(mats[p].bumpMap,mats[p].map);assert.ok(mats[p].bumpScale>0&&mats[p].bumpScale<=.025);assert.equal(mats[p].side,THREE.DoubleSide);assert.equal(mats[p].map.colorSpace,THREE.SRGBColorSpace);assert.equal(mats[p].vertexColors,true);}
 assert.equal(mats.parapets.map.wrapT,THREE.ClampToEdgeWrapping);assert.equal(mats.piers.map.wrapT,THREE.RepeatWrapping);
});
test('surface UVs and shading keep every certified structural mesh vertex and bounds exactly unchanged; rail cap tracks local grade',async()=>{
 const {decorateViaductGeometry}=await modules();const bridges=buildTuscanViaducts({samples:points,index:makeRoadIndex(points),groundHeight:()=>275});assert.equal(bridges.length,1);
 for(const b of bridges)for(const part of parts){const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.BufferAttribute(Float32Array.from(b[part]),3));geometry.computeVertexNormals();geometry.computeBoundingBox();const before=[...geometry.attributes.position.array],normals=[...geometry.attributes.normal.array],bounds=geometry.boundingBox.clone();
  decorateViaductGeometry(THREE,geometry,part);assert.deepEqual([...geometry.attributes.position.array],before);assert.deepEqual([...geometry.attributes.normal.array],normals);geometry.computeBoundingBox();assert.ok(bounds.equals(geometry.boundingBox));assert.equal(geometry.attributes.uv.count,geometry.attributes.position.count);assert.equal(geometry.attributes.color.count,geometry.attributes.position.count);assert.ok(geometry.attributes.uv.array.every(Number.isFinite));assert.ok(geometry.attributes.color.array.every(x=>Number.isFinite(x)&&x>.68&&x<=1));
  if(part==='parapets'){const uv=geometry.attributes.uv;const p=geometry.attributes.position;const n=geometry.attributes.normal;let sidePairs=0;for(let i=0;i<p.count;i+=6){if(Math.abs(n.getY(i))>.5)continue;for(let j=i;j<i+6;j++)for(let k=j+1;k<i+6;k++){if(p.getX(j)===p.getX(k)&&p.getZ(j)===p.getZ(k)&&Math.abs(p.getY(j)-p.getY(k))>.8){assert.ok((p.getY(j)-p.getY(k))*(uv.getY(j)-uv.getY(k))>0);assert.ok(Math.abs(uv.getY(j)-uv.getY(k))>.80);sidePairs++;}}}assert.ok(sidePairs>100,'grade-aligned rail side pairs');}
 }
});
test('world renderer applies the shared finish to existing certified solids and caches the material module',()=>{
 const page=readFileSync(new URL('../ride.html',import.meta.url),'utf8'),sw=readFileSync(new URL('../sw.js',import.meta.url),'utf8');const asset=page.match(/from '\.\/(assets\/viaduct-surface\.mjs\?v=\d+)'/)?.[1];assert.ok(asset);assert.ok(sw.includes(`'/${asset}'`));
 assert.match(page,/const viaductMaterials\s*=\s*createViaductMaterials\(THREE\)/);assert.match(page,/decorateViaductGeometry\(THREE,geo,part\)/);assert.match(page,/new THREE\.Mesh\(geo,viaductMaterials\[part\]\)/);assert.match(page,/structure\.name=`Tuscan gateway viaduct \$\{part\}`/);
});
