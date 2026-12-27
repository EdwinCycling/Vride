import test from 'node:test';import assert from 'node:assert/strict';import {simulatedCutRimSections,simulatedCutRimTriangles} from '../assets/simulated-road-structures.mjs';
const grid={x0:0,z0:0,step:10};
// Piecewise triangle ground with arbitrary non-coplanar vertex heights.
const h=(i,j)=>Math.sin(i*1.3+j*.9)*4+Math.cos(j*2.7-i)*2;
function ground(x,z){const ix=Math.floor(x/10),iz=Math.floor(z/10),u=x/10-ix,v=z/10-iz;const a=h(ix,iz),b=h(ix,iz+1),c=h(ix+1,iz+1),d=h(ix+1,iz);return u+v<=1?a+(d-a)*u+(b-a)*v:c+(b-c)*(1-u)+(d-c)*(1-v);}
const mix=(a,b,t)=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,z:a.z+(b.z-a.z)*t});
function fixture(a,b){const top=p=>({x:p[0],z:p[1],y:ground(...p)+.025});const outerA=top(a),outerB=top(b),innerA={...outerA,x:outerA.x-2,y:-8},innerB={...outerB,x:outerB.x-3,y:-5};return{outerA,outerB,innerA,innerB};}
for(const [i,[a,b]] of [[[-13,3],[24,18]],[[4,1],[9,9]],[[4,1],[4,25]],[[-10,-10],[20,20]],[[24,18],[-13,3]]].entries())test('cut rim follows source triangles '+i,()=>{const {outerA,outerB,innerA,innerB}=fixture(a,b),parts=simulatedCutRimSections(innerA,innerB,outerA,outerB,ground,grid);assert(parts.length>1);assert.equal(parts[0][0],innerA);assert.equal(parts.at(-1)[1],innerB);assert.equal(parts[0][2],outerA);assert.equal(parts.at(-1)[3],outerB);const len=Math.hypot(outerB.x-outerA.x,outerB.z-outerA.z);for(const [j,[ia,ib,oa,ob]] of parts.entries()){if(j){assert.equal(ia,parts[j-1][1]);assert.equal(oa,parts[j-1][3]);}for(const t of [0,.01,.25,.5,.75,.99,1]){const p=mix(oa,ob,t),u=Math.hypot(p.x-outerA.x,p.z-outerA.z)/len,inner=mix(ia,ib,t),expected=mix(innerA,innerB,u);assert(Math.abs(p.y-ground(p.x,p.z)-.025)<1e-8,JSON.stringify({p,t}));assert(Math.hypot(inner.x-expected.x,inner.y-expected.y,inner.z-expected.z)<1e-8);}}});
test('no grid crossings and unscoped renderer preserve original faces and point references',()=>{const f=fixture([1,1],[2,2]),args=[f.innerA,f.innerB,f.outerA,f.outerB,ground];for(const g of [grid,null,{x0:0,z0:0,step:0}])assert.deepEqual(simulatedCutRimSections(...args,g),[args.slice(0,4)]);});

test('triangle fan preserves exact original XY coverage, including concave/vertical bands',()=>{
 const {innerA,innerB,outerA,outerB}=fixture([-13,3],[24,18]);const area=(a,b,c)=>((b.x-a.x)*(c.z-a.z)-(b.z-a.z)*(c.x-a.x))/2;
 for(const a of [innerA,{x:outerB.x-1,z:outerB.z+4,y:-4},{...outerA,y:outerA.y-10}]){
  const faces=simulatedCutRimTriangles(a,innerB,outerA,outerB,ground,grid);assert(faces.length>2);assert.deepEqual(faces[0],[a,innerB,outerA]);
  const original=area(a,innerB,outerA)+area(innerB,outerB,outerA);const total=faces.reduce((sum,t)=>sum+area(...t),0);assert(Math.abs(original-total)<1e-8);
  for(const tri of faces.slice(1))assert.equal(tri[0],innerB);
 }
});

test('integrated scope only enables the exact rim fan for French EPSG2154 SIM routes, cache query matches',async()=>{
 const {readFile}=await import('node:fs/promises');const [ride,sw]=await Promise.all(['../ride.html','../sw.js'].map(x=>readFile(new URL(x,import.meta.url),'utf8')));assert.match(ride,/rimGrid:SIM_ROUTE&&\(real\.terrainOriginEPSG2154\|\|sellaCutScoped\)\?\{x0:X0,z0:Z0,step:TC\}:null/);const version=ride.match(/simulated-road-structures\.mjs\?v=\d+/)?.[0];assert(version&&sw.includes('/assets/'+version));
});
