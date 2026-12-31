import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {HERRIOT_EDGES} from '../assets/james-herriot-world.mjs';
import {HERRIOT_PADS} from '../assets/james-herriot-pads.mjs';
import {herriotRelief} from '../assets/james-herriot-terrain.mjs';
import {WORLD_MAP_GRAPH} from '../assets/world-map-graph.js';
import {buildWorldRouteGeometry} from '../assets/world-route-geometry.js';
import {createElevationProfileSampler} from '../assets/world-route-runtime.js';
import {measureHerriotGrades} from './herriot-gradient-audit.mjs';
import {createWorldRoadLayout,createWorldRideSurface} from '../assets/ride-surface.js';
import {makeRoadSamples,makeRoadIndex,fitRoadbed} from '../assets/world-roadbed.js';
import {buildStelvioRoadSupports} from '../assets/stelvio-road-support.js';
import {auditWorldRoadContact} from '../assets/world-road-contact-audit.mjs';
const source=HERRIOT_EDGES.find(e=>e.id==='herriot-moor-return');
const graph=buildWorldRouteGeometry(WORLD_MAP_GRAPH),roads=graph.segments.filter(e=>e.id.startsWith('herriot-')),edge=roads.find(e=>e.id===source.id);
const samplers=new Map(),heightAt=(p,m)=>{if(!samplers.has(p))samplers.set(p,createElevationProfileSampler(p));return samplers.get(p)(m);};
const seam=2002.9824486420064,oldLength=3205.6509156381267,hash=v=>createHash('sha256').update(v).digest('hex');

test('Moorland west geometry, vertical profile and original physical ribbon rows remain exactly preserved',()=>{
  // Witnesses measured from da3cad74 before eastern contour changes.
  assert.equal(hash(JSON.stringify(edge.mapPoints.slice(0,665))),'13f727ce8e95570ccbf9de7ce17a890baef41a3ea63b1d52ef3a8524d15e7c63');
  assert.equal(hash(JSON.stringify(edge.elevationProfile.filter(p=>p[0]<=2044.423698282535))),'e35c72634e1e0bb790d46c3ad15849b4c40bf2b87efafefac3eb3659dcb374fb');
  const sample=createElevationProfileSampler(edge.elevationProfile),heights=Float64Array.from(Array.from({length:2003},(_,m)=>sample(m)));
  assert.equal(hash(Buffer.from(heights.buffer)),'1fdc3f7d7bdc7f3d257f2679cf4ed158517bbc395b6f5797fa93a7d3489eac20');
  // Existing road chunk schedule was four equally sized, 2m-step runs. New
  // streaming partition differs; compare physical old row positions/UVs at
  // their original stations, not chunk topology or newly tessellated rows.
  const layout=createWorldRoadLayout(edge,heightAt),rows=[];
  for(let c=0;c<4;c++){const from=c/4,to=(c+1)/4,steps=Math.ceil((to-from)*oldLength/2);for(let i=0;i<=steps;i++){
    const m=(from+(to-from)*i/steps)*oldLength;if(m>seam-2)continue;
    const r=layout.row(m/layout.mapLength);rows.push(...r.a.slice(0,5),...r.b.slice(0,5));
  }}
  assert.equal(rows.length/10,1004);
  assert.equal(hash(Buffer.from(Float32Array.from(rows).buffer)),'4ad28cf53ff91b1dd4f37ae0542f413d86f256e9a172e2ec2b96a9f1e998ba00');
  // Actual renderer also has 16m Tan Hill and 24m Reeth junction paint cuts.
  const rendered=createWorldRoadLayout(edge,heightAt,{junctionRanges:[[0,16/edge.lengthMeters],[1-24/edge.lengthMeters,1]]}),renderedRows=[];
  for(let c=0;c<4;c++){
    const from=c/4,to=(c+1)/4,cuts=[from,to,...[16/oldLength,1-24/oldLength].filter(x=>x>from&&x<to)].sort((a,b)=>a-b);
    for(let k=1;k<cuts.length;k++){const a=cuts[k-1],b=cuts[k],steps=Math.ceil((b-a)*oldLength/2);for(let i=0;i<=steps;i++){
      const m=(a+(b-a)*i/steps)*oldLength;if(m>seam-2)continue;
      const r=rendered.row(m/rendered.mapLength);renderedRows.push(...r.a.slice(0,5),...r.b.slice(0,5));
    }}
  }
  assert.equal(renderedRows.length/10,1005);
  assert.equal(hash(Buffer.from(Float32Array.from(renderedRows).buffer)),'66c8c6f2955f0f64d5eb8afa003bd96b6f2c272a54e94ef289c476d9043ce9b2');
});

test('Moorland eastern return alone is below 10%; western limitation remains explicit',()=>{
  assert.ok(source.lengthMeters>3900&&source.lengthMeters<3950);
  const f=measureHerriotGrades(source,1),r=measureHerriotGrades(source,-1);
  assert.equal(f.thresholds[10].meters,500);assert.equal(r.thresholds[10].longestMeters,1207);
  const sample=createElevationProfileSampler(edge.elevationProfile);let peak=0;
  for(let m=Math.ceil(seam);m<source.lengthMeters;m++) {const a=m-5,b=Math.min(source.lengthMeters,m+5);peak=Math.max(peak,Math.abs(100*(sample(b)-sample(a))/(b-a)));}
  assert.ok(peak<10,`Eastern section grade ${peak}`);
  let m=0,minPad=Infinity;for(let i=1;i<edge.mapPoints.length;i++){
    const a=edge.mapPoints[i-1],p=edge.mapPoints[i];m+=Math.hypot(p[0]-a[0],p[1]-a[1]);if(m<seam)continue;
    const cutFill=sample(m)-herriotRelief(...p);assert.ok(Math.abs(cutFill)<1.5,`Eastern cut/fill ${cutFill}`);
    for(const pad of HERRIOT_PADS)minPad=Math.min(minPad,Math.hypot(p[0]-pad.x,p[1]-pad.z));
  }
  assert.ok(minPad>140,`Eastern fixed pad too close: ${minPad}`);
  const nodes=new Map(graph.nodes.map(n=>[n.id,n]));for(const node of [source.from,source.to]){
    const adjacent=graph.segments.filter(e=>e.from===node||e.to===node),tangents=adjacent.map(e=>{const points=e.from===node?e.mapPoints:[...e.mapPoints].reverse(),a=points[0],p=points.find(q=>Math.hypot(q[0]-a[0],q[1]-a[1])>=10);return {id:e.id,angle:Math.atan2(p[1]-a[1],p[0]-a[0]),point:a};});
    const t=tangents.find(t=>t.id===source.id);assert.ok(Math.abs((node===source.from?edge.elevationProfile[0][1]:edge.elevationProfile.at(-1)[1])-nodes.get(node).elevationMeters)<1e-6);
    for(const adj of tangents.filter(a=>a.id!==source.id)){
      assert.ok(Math.hypot(adj.point[0]-t.point[0],adj.point[1]-t.point[1])<.001);
      const separation=Math.abs(Math.atan2(Math.sin(t.angle-adj.angle),Math.cos(t.angle-adj.angle)))*180/Math.PI;assert.ok(separation>=55,`${node}: ${adj.id} separation ${separation}`);
    }
  }
});

test('Moorland eastern return: physical ribbon and earth support on local Herriot relief proxy',async()=>{
  const samples=makeRoadSamples(roads,heightAt),index=makeRoadIndex(samples),layout=createWorldRoadLayout(edge,heightAt),surface=createWorldRideSurface(new Map([[edge.id,layout]]));
  const natural=(x,z)=>{const raw=herriotRelief(x,z),n=index.nearest(x,z,110);if(!n)return raw;const t=Math.max(0,Math.min(1,(n.d-18)/92)),k=t*t*(3-2*t);return (n.y-.6)*(1-k)+raw*k;};
  for(const step of [40,58,80]){
    const n=Math.ceil(5000/step),size=n*step,cx=-17000,cz=-13400,origin=-size/2,grid=new Float32Array((n+1)**2);
    for(let z=0;z<=n;z++)for(let x=0;x<=n;x++)grid[z*(n+1)+x]=natural(cx+origin+x*step,cz+origin+z*step);
    fitRoadbed({heights:grid,gridSize:n,worldSize:size,samples:samples.map(p=>({...p,x:p.x-cx,z:p.z-cz}))});
    const ground=(x,z)=>{const fx=(x-cx-origin)/step,fz=(z-cz-origin)/step,ix=Math.min(n-1,Math.max(0,Math.floor(fx))),iz=Math.min(n-1,Math.max(0,Math.floor(fz))),u=Math.max(0,Math.min(1,fx-ix)),v=Math.max(0,Math.min(1,fz-iz));const a=grid[iz*(n+1)+ix],b=grid[(iz+1)*(n+1)+ix],c=grid[iz*(n+1)+ix+1],d=grid[(iz+1)*(n+1)+ix+1];return u+v<=1?a+(c-a)*u+(b-a)*v:d+(b-d)*(1-u)+(c-d)*(1-v);};
    const support=buildStelvioRoadSupports({samples,index,groundHeight:ground,dryLandAt:()=>true}),eastLength=edge.lengthMeters-seam;
    const audit=await auditWorldRoadContact({segment:{...edge,lengthMeters:eastLength},spacing:4,supports:support,ground,surface:(ref,lane,out)=>surface.sample({...ref,ratio:(seam+ref.ratio*eastLength)/edge.lengthMeters},lane,out)});
    assert.equal(audit.missing,0,JSON.stringify(audit));assert.equal(audit.belowGround,0,JSON.stringify(audit));assert.equal(audit.uncovered,0,JSON.stringify(audit));
    assert.equal(support.filter(s=>s.segmentId===edge.id&&s.to>seam).reduce((sum,s)=>sum+s.omitted,0),0);
  }
});
