import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../assets/vendor/three/0.160.0/build/three.module.js';
import {createSheepVisualKit} from '../assets/sheep-visual-kit.mjs';
const meshes=body=>{let rows=[];body.traverse(o=>{if(o.isMesh)rows.push(o);});return rows;};
test('procedural adult sheep retain six draw meshes, shared geometry and a rooted size envelope',()=>{const kit=createSheepVisualKit(T),a=kit.mount(()=>.4),b=kit.mount(()=>.4);const x=meshes(a.body),y=meshes(b.body);assert.equal(x.length,6);assert.equal(y.length,6);assert.ok(x.every((o,i)=>o.material===x[0].material&&o.geometry===y[i].geometry&&o.geometry.attributes.color.count===o.geometry.attributes.position.count));const tris=x.reduce((s,o)=>s+o.geometry.index.count/3,0);assert.ok(tris<=2100,tris);a.body.updateMatrixWorld(true);const box=new T.Box3().setFromObject(a.body);assert.ok(box.min.y>=-.025&&box.min.y<=.08);assert.ok(box.max.y<=1.12&&box.max.y>=.7);assert.ok(box.max.z-box.min.z<=1.65);assert.ok(box.max.x-box.min.x<=.85);});
test('grazing and subtle stepping remain grounded and within the old placement envelope',()=>{const a=createSheepVisualKit(T).mount(()=>.7),initial=a.body.position.clone();for(let t=0;t<45;t+=.25){a.animate(t);a.body.updateMatrixWorld(true);const box=new T.Box3().setFromObject(a.body);assert.ok(box.min.y>-.06,box.min.y);assert.ok(box.max.y<1.20);assert.ok(box.max.z-box.min.z<1.7);assert.deepEqual(a.body.position.toArray(),initial.toArray());}});
test('sheep use the studio at high detail and the shared visual kit below it',async()=>{
 const fs=await import('node:fs/promises'),life=await fs.readFile(new URL('../assets/ride-roadside-life.js',import.meta.url),'utf8'),ride=await fs.readFile(new URL('../ride.html',import.meta.url),'utf8');
 assert.ok(life.includes("species!=='sheep'||lastDetail>=85"));
 assert.ok(life.includes("species==='sheep'?sheepVisuals.mount(r)"));
 assert.ok(life.includes("from './sheep-visual-kit.mjs?v=2'"));
 assert.match(ride,/from '\.\/assets\/ride-roadside-life\.js\?v=19'/);
});
