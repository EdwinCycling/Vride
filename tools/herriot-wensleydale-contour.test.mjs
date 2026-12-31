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
import {herriotCrossingFrames,herriotWaterProtection,shapeBeckHeight} from '../assets/james-herriot-water.mjs';
import {sourceSampler} from '../assets/landscape-objects/placement-context.mjs';
const source=HERRIOT_EDGES.find(e=>e.id==='herriot-wensleydale');
const graph=buildWorldRouteGeometry(WORLD_MAP_GRAPH),roads=graph.segments.filter(e=>e.id.startsWith('herriot-')),edge=roads.find(e=>e.id===source.id);
const samplers=new Map(),heightAt=(p,m)=>{if(!samplers.has(p))samplers.set(p,createElevationProfileSampler(p));return samplers.get(p)(m);};
const samples=makeRoadSamples(roads,heightAt),frames=herriotCrossingFrames(samples),at=sourceSampler(samples),hash=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');

test('Wensleydale contour preserves the historical farm owners and beck axis',()=>{
  assert.equal(hash(edge.mapPoints.slice(0,165)),'7e72cc8c4513b36f0a1d8c533d99ab432506b6c6fc808dd3eb724be90ed16836');
  const owner=[68,85,95,105,125,165,205,410,420,430].map(m=>{const p=at(edge.id,m);return [p.x,p.y,p.z,p.tx,p.tz].map(x=>+x.toFixed(8));});
  // Baseline owner points match except a 0.335mm change at 410m on the long beck ramp.
  assert.equal(hash(owner),'a4115a5c955dc1fd5548748a076f426d9d79efededfbb6a1cd077cf35c86947e');
  const frame=frames.find(f=>f.id==='wensley-beck'),original={station:420,gradient:.024,x:-15945.089734369574,z:-15526.337681950446,y:231.99320000853805,tx:.599750831875356,tz:.8001868154779972,roadWidth:4.6,deckLengthMeters:20.82};
  for(const [k,v] of Object.entries(original))assert.ok(Math.abs(frame[k]-v)<1e-8,`Beck ${k} changed`);
  assert.ok(Math.abs(frame.grade-(-.00003183937835338042))<.00003);
});

test('Wensleydale real terrain climb is under 10%; separate short reverse ramps replace the old sustained descent',()=>{
  assert.ok(source.lengthMeters>2050&&source.lengthMeters<2080);assert.equal(source.from,'herriot-hawes');assert.equal(source.to,'herriot-askrigg');
  const f=measureHerriotGrades(source),r=measureHerriotGrades(source,-1);assert.ok(f.peakPercent<9.5);assert.equal(f.thresholds[10].meters,0);assert.ok(r.peakPercent<13.6);assert.ok(r.thresholds[10].longestMeters<=85);assert.equal(r.thresholds[15].meters,0);
  let m=0,minPad=Infinity,minRadius=Infinity;const stations=[0];for(let i=1;i<edge.mapPoints.length;i++){
    const a=edge.mapPoints[i-1],p=edge.mapPoints[i];m+=Math.hypot(p[0]-a[0],p[1]-a[1]);stations.push(m);
    assert.ok(Math.abs(heightAt(edge.elevationProfile,m)-herriotRelief(...p))<3,`Cut/fill at ${m}`);
    if(m>493.77)for(const pad of HERRIOT_PADS)minPad=Math.min(minPad,Math.hypot(p[0]-pad.x,p[1]-pad.z));
  }
  assert.ok(minPad>60,`Pad centre distance ${minPad}`);
  const points=edge.mapPoints;for(let i=1;i<points.length-1;i++){const [a,b,c]=points.slice(i-1,i+2),ab=Math.hypot(b[0]-a[0],b[1]-a[1]),bc=Math.hypot(c[0]-b[0],c[1]-b[1]),ac=Math.hypot(c[0]-a[0],c[1]-a[1]),t=Math.abs((b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]));if(t>1e-8)minRadius=Math.min(minRadius,ab*bc*ac/(2*t));
    for(let j=i+1;j<points.length;j++)if(stations[j]-stations[i]>65)assert.ok(Math.hypot(b[0]-points[j][0],b[1]-points[j][1])>55,'Nonadjacent route overlap');}
  assert.ok(minRadius>19);let otherClear=Infinity;for(let i=1;i<points.length-1;i++){if(stations[i]<493.77||source.lengthMeters-stations[i]<45)continue;for(const road of roads.filter(e=>e.id!==edge.id))for(const p of road.mapPoints)otherClear=Math.min(otherClear,Math.hypot(points[i][0]-p[0],points[i][1]-p[1]));}assert.ok(otherClear>35,`Nearby other route ${otherClear}`);
  const nodes=new Map(graph.nodes.map(n=>[n.id,n]));for(const node of [source.from,source.to]){
    const adjacent=graph.segments.filter(e=>e.from===node||e.to===node),tangents=adjacent.map(e=>{const points=e.from===node?e.mapPoints:[...e.mapPoints].reverse(),a=points[0],p=points.find(q=>Math.hypot(q[0]-a[0],q[1]-a[1])>=10);return {id:e.id,angle:Math.atan2(p[1]-a[1],p[0]-a[0]),point:a};});
    const t=tangents.find(t=>t.id===source.id);assert.ok(Math.abs((node===source.from?edge.elevationProfile[0][1]:edge.elevationProfile.at(-1)[1])-nodes.get(node).elevationMeters)<1e-6);
    for(const adj of tangents.filter(a=>a.id!==source.id)){
      assert.ok(Math.hypot(adj.point[0]-t.point[0],adj.point[1]-t.point[1])<.001);
      assert.ok(Math.abs(Math.atan2(Math.sin(t.angle-adj.angle),Math.cos(t.angle-adj.angle)))*180/Math.PI>=68);
    }
  }
});
test('Wensleydale local terrain proxy retains supported road and existing beck span',async()=>{
  const index=makeRoadIndex(samples),layout=createWorldRoadLayout(edge,heightAt),surface=createWorldRideSurface(new Map([[edge.id,layout]]));
  const natural=(x,z)=>{const raw=herriotRelief(x,z),n=index.nearest(x,z,110);if(!n)return raw;const t=Math.max(0,Math.min(1,(n.d-18)/92)),k=t*t*(3-2*t);return (n.y-.6)*(1-k)+raw*k;};
  for(const step of [40,58,80]){
    const n=Math.ceil(5000/step),size=n*step,cx=-15700,cz=-15350,origin=-size/2,grid=new Float32Array((n+1)**2);
    for(let z=0;z<=n;z++)for(let x=0;x<=n;x++)grid[z*(n+1)+x]=natural(cx+origin+x*step,cz+origin+z*step);
    fitRoadbed({heights:grid,gridSize:n,worldSize:size,samples:samples.map(p=>({...p,x:p.x-cx,z:p.z-cz}))});
    const ground=(x,z)=>{const fx=(x-cx-origin)/step,fz=(z-cz-origin)/step,ix=Math.min(n-1,Math.max(0,Math.floor(fx))),iz=Math.min(n-1,Math.max(0,Math.floor(fz))),u=Math.max(0,Math.min(1,fx-ix)),v=Math.max(0,Math.min(1,fz-iz));const a=grid[iz*(n+1)+ix],b=grid[(iz+1)*(n+1)+ix],c=grid[iz*(n+1)+ix+1],d=grid[(iz+1)*(n+1)+ix+1];let y=u+v<=1?a+(c-a)*u+(b-a)*v:d+(b-d)*(1-u)+(c-d)*(1-v);for(const f of frames)y=shapeBeckHeight(f,x,z,y);return y;};
    const support=buildStelvioRoadSupports({samples,index,groundHeight:ground,dryLandAt:(x,z)=>herriotWaterProtection(frames,x,z)<=.03});
    const audit=await auditWorldRoadContact({segment:edge,spacing:4,supports:support,bridges:frames.map(f=>({...f,from:f.station-f.deckLengthMeters/2,to:f.station+f.deckLengthMeters/2})),ground,surface:(ref,lane,out)=>surface.sample(ref,lane,out)});
    assert.equal(audit.missing,0,JSON.stringify(audit));assert.equal(audit.belowGround,0,JSON.stringify(audit));assert.equal(audit.uncovered,0,JSON.stringify(audit));assert.ok(audit.bridge>0,JSON.stringify(audit));
    assert.equal(support.filter(s=>s.segmentId===edge.id).reduce((sum,s)=>sum+s.omitted,0),0);
  }
});
