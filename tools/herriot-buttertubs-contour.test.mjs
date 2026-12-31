import test from 'node:test';
import assert from 'node:assert/strict';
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

const source=HERRIOT_EDGES.find(e=>e.id==='herriot-buttertubs-north');
const graph=buildWorldRouteGeometry(WORLD_MAP_GRAPH),roads=graph.segments.filter(e=>e.id.startsWith('herriot-')),edge=roads.find(e=>e.id===source.id);
const samplers=new Map(),heightAt=(p,m)=>{if(!samplers.has(p))samplers.set(p,createElevationProfileSampler(p));return samplers.get(p)(m);};

test('Buttertubs north preserves its summit and has no long steep grades',()=>{
  assert.ok(source.lengthMeters>2900&&source.lengthMeters<3100);
  assert.equal(source.from,'herriot-muker');assert.equal(source.to,'herriot-buttertubs');
  for(const direction of [1,-1]){const result=measureHerriotGrades(source,direction);assert.ok(result.peakPercent<=10,JSON.stringify(result));assert.equal(result.thresholds[10].meters,0);}
  let m=0,minPad=Infinity;
  for(let i=1;i<edge.mapPoints.length;i++){
    const a=edge.mapPoints[i-1],p=edge.mapPoints[i];m+=Math.hypot(p[0]-a[0],p[1]-a[1]);
    const cutFill=heightAt(edge.elevationProfile,m)-herriotRelief(...p);
    assert.ok(Math.abs(cutFill)<9,`Excessive earthwork at ${m.toFixed(0)}m: ${cutFill.toFixed(2)}m`);
    for(const pad of HERRIOT_PADS)minPad=Math.min(minPad,Math.hypot(p[0]-pad.x,p[1]-pad.z));
  }
  assert.ok(minPad>250,`Fixed foundation too close: ${minPad}`);
});

test('Buttertubs joins its existing neighbours with distinct, safe outbound tangents',()=>{
  const nodes=new Map(graph.nodes.map(n=>[n.id,n]));
  for(const node of [source.from,source.to]){
    const adjacent=graph.segments.filter(e=>e.from===node||e.to===node);
    const tangents=adjacent.map(e=>{const points=e.from===node?e.mapPoints:[...e.mapPoints].reverse(),a=points[0],p=points.find(q=>Math.hypot(q[0]-a[0],q[1]-a[1])>=10);return {id:e.id,angle:Math.atan2(p[1]-a[1],p[0]-a[0]),point:a};});
    const t=tangents.find(t=>t.id===source.id),nodeHeight=nodes.get(node).elevationMeters;
    assert.ok(Math.abs((node===source.from?edge.elevationProfile[0][1]:edge.elevationProfile.at(-1)[1])-nodeHeight)<1e-6);
    for(const adj of tangents.filter(a=>a.id!==source.id)){
      assert.ok(Math.hypot(adj.point[0]-t.point[0],adj.point[1]-t.point[1])<.001);
      const separation=Math.abs(Math.atan2(Math.sin(t.angle-adj.angle),Math.cos(t.angle-adj.angle)))*180/Math.PI;
      assert.ok(separation>=55,`${node}: ${adj.id} separation ${separation}`);
    }
  }
});

test('Buttertubs contour: production ribbon and earth support on local Herriot relief proxy',async()=>{
  const samples=makeRoadSamples(roads,heightAt),index=makeRoadIndex(samples),layout=createWorldRoadLayout(edge,heightAt),surface=createWorldRideSurface(new Map([[edge.id,layout]]));
  // Reproduce the local relief/road blend and physical roadbed. This is a
  // deterministic CPU proxy, not the global renderer's final terrain witness.
  const natural=(x,z)=>{const raw=herriotRelief(x,z),n=index.nearest(x,z,110);if(!n)return raw;const t=Math.max(0,Math.min(1,(n.d-18)/92)),k=t*t*(3-2*t);return (n.y-.6)*(1-k)+raw*k;};
  for(const step of [40,58,80]){
    const n=Math.ceil(5000/step),size=n*step,cx=-16500,cz=-14500,origin=-size/2,grid=new Float32Array((n+1)**2);
    for(let z=0;z<=n;z++)for(let x=0;x<=n;x++)grid[z*(n+1)+x]=natural(cx+origin+x*step,cz+origin+z*step);
    fitRoadbed({heights:grid,gridSize:n,worldSize:size,samples:samples.map(p=>({...p,x:p.x-cx,z:p.z-cz}))});
    const ground=(x,z)=>{const fx=(x-cx-origin)/step,fz=(z-cz-origin)/step,ix=Math.min(n-1,Math.max(0,Math.floor(fx))),iz=Math.min(n-1,Math.max(0,Math.floor(fz))),u=Math.max(0,Math.min(1,fx-ix)),v=Math.max(0,Math.min(1,fz-iz));const a=grid[iz*(n+1)+ix],b=grid[(iz+1)*(n+1)+ix],c=grid[iz*(n+1)+ix+1],d=grid[(iz+1)*(n+1)+ix+1];return u+v<=1?a+(c-a)*u+(b-a)*v:d+(b-d)*(1-u)+(c-d)*(1-v);};
    const support=buildStelvioRoadSupports({samples,index,groundHeight:ground,dryLandAt:()=>true});
    const audit=await auditWorldRoadContact({segment:edge,spacing:4,supports:support,ground,surface:(ref,lane,out)=>surface.sample(ref,lane,out)});
    assert.equal(audit.missing,0,JSON.stringify(audit));assert.equal(audit.belowGround,0,JSON.stringify(audit));assert.equal(audit.uncovered,0,JSON.stringify(audit));
    assert.equal(support.filter(s=>s.segmentId===edge.id).reduce((sum,s)=>sum+s.omitted,0),0);
  }
});
