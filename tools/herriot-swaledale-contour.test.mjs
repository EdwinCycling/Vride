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
const source=HERRIOT_EDGES.find(e=>e.id==='herriot-swaledale');
const graph=buildWorldRouteGeometry(WORLD_MAP_GRAPH),roads=graph.segments.filter(e=>e.id.startsWith('herriot-')),edge=roads.find(e=>e.id===source.id);
const samplers=new Map(),heightAt=(p,m)=>{if(!samplers.has(p))samplers.set(p,createElevationProfileSampler(p));return samplers.get(p)(m);};
const samples=makeRoadSamples(roads,heightAt),frames=herriotCrossingFrames(samples),at=sourceSampler(samples),hash=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');

test('Swaledale farm, beck crossing and complete flock search keep their source owners',()=>{
  // Measured at f5c483c5 before regrade. All original horizontal axis points
  // through metre 916.708, including flock candidate range 760–880, survive.
  assert.equal(hash(edge.mapPoints.slice(0,305)),'b933259adea112afbe00c04d6782a6c70a0c3fd403fbefe883b172837170fb19');
  assert.equal(hash(edge.elevationProfile.filter(p=>p[0]<=249.09434575525003)),'3014ca634f494c3b94d9a03c5e7b04f6a4dbc8056a0bedb13fc20426113bba2d');
  assert.equal(hash(edge.elevationProfile.filter(p=>p[0]>=584.1917128613073&&p[0]<=752.6033352363712)),'b0d0fa8ae3328062adeadbe85360bad59e08a3e1518e41ed4086d029ad3dc750');
  const oldFrame={station:670,gradient:.038,x:-16993.940594163047,z:-13586.424766645554,y:242.1191199018117,tx:-.9150796505382893,tz:-.40327314957820104,nx:.40327314957820104,nz:-.9150796505382893,roadWidth:2.75,grade:.0003213469530454689,deckLengthMeters:5.14};
  const frame=frames.find(f=>f.id==='swaledale-beck');assert.equal(frame.segmentId,edge.id);
  for(const [k,v] of Object.entries(oldFrame))assert.ok(Math.abs(frame[k]-v)<1e-9,`Bridge ${k} changed`);
  const farm=at(edge.id,135),oldFarm={x:-16626.793899016797,y:281.05782566875195,z:-13246.21132107376,tx:-.9353300137480879,tz:-.35377643418125226};
  for(const [k,v] of Object.entries(oldFarm))assert.ok(Math.abs(farm[k]-v)<1e-9,`Farm access ${k} changed`);
  const flock=[760,784,802,820,838,856,880].map(m=>{const p=at(edge.id,m);return [p.x,p.z,p.tx,p.tz].map(x=>+x.toFixed(8));});
  assert.equal(hash(flock),'7cf959aec1a25c306224094cee1bc81902ad51700dd0f6176fdb3b7aa4886205');
});

test('Swaledale genuine vertical alignment and longer contour descent stay under 10% both ways',()=>{
  assert.ok(source.lengthMeters>1880&&source.lengthMeters<1930);assert.equal(source.from,'herriot-reeth');assert.equal(source.to,'herriot-muker');
  for(const direction of [1,-1]){const result=measureHerriotGrades(source,direction);assert.ok(result.peakPercent<=10,JSON.stringify(result));assert.equal(result.thresholds[10].meters,0);}
  let m=0,minPad=Infinity;for(let i=1;i<edge.mapPoints.length;i++){
    const a=edge.mapPoints[i-1],p=edge.mapPoints[i];m+=Math.hypot(p[0]-a[0],p[1]-a[1]);
    const cutFill=heightAt(edge.elevationProfile,m)-herriotRelief(...p);assert.ok(Math.abs(cutFill)<5.6,`Cut/fill ${cutFill} at ${m}`);
    if(m>916.7077393472149)for(const pad of HERRIOT_PADS)minPad=Math.min(minPad,Math.hypot(p[0]-pad.x,p[1]-pad.z));
  }
  assert.ok(minPad>700);
  const nodes=new Map(graph.nodes.map(n=>[n.id,n]));for(const node of [source.from,source.to]){
    const adjacent=graph.segments.filter(e=>e.from===node||e.to===node),tangents=adjacent.map(e=>{const points=e.from===node?e.mapPoints:[...e.mapPoints].reverse(),a=points[0],p=points.find(q=>Math.hypot(q[0]-a[0],q[1]-a[1])>=10);return {id:e.id,angle:Math.atan2(p[1]-a[1],p[0]-a[0]),point:a};});
    const t=tangents.find(t=>t.id===source.id);assert.ok(Math.abs((node===source.from?edge.elevationProfile[0][1]:edge.elevationProfile.at(-1)[1])-nodes.get(node).elevationMeters)<1e-6);
    for(const adj of tangents.filter(a=>a.id!==source.id)){
      assert.ok(Math.hypot(adj.point[0]-t.point[0],adj.point[1]-t.point[1])<.001);
      const separation=Math.abs(Math.atan2(Math.sin(t.angle-adj.angle),Math.cos(t.angle-adj.angle)))*180/Math.PI;assert.ok(separation>=80,`${node}: ${adj.id} separation ${separation}`);
    }
  }
});

test('Swaledale local terrain proxy retains supported road and existing beck span',async()=>{
  const index=makeRoadIndex(samples),layout=createWorldRoadLayout(edge,heightAt),surface=createWorldRideSurface(new Map([[edge.id,layout]]));
  const natural=(x,z)=>{const raw=herriotRelief(x,z),n=index.nearest(x,z,110);if(!n)return raw;const t=Math.max(0,Math.min(1,(n.d-18)/92)),k=t*t*(3-2*t);return (n.y-.6)*(1-k)+raw*k;};
  for(const step of [40,58,80]){
    const n=Math.ceil(5000/step),size=n*step,cx=-16900,cz=-13600,origin=-size/2,grid=new Float32Array((n+1)**2);
    for(let z=0;z<=n;z++)for(let x=0;x<=n;x++)grid[z*(n+1)+x]=natural(cx+origin+x*step,cz+origin+z*step);
    fitRoadbed({heights:grid,gridSize:n,worldSize:size,samples:samples.map(p=>({...p,x:p.x-cx,z:p.z-cz}))});
    const ground=(x,z)=>{const fx=(x-cx-origin)/step,fz=(z-cz-origin)/step,ix=Math.min(n-1,Math.max(0,Math.floor(fx))),iz=Math.min(n-1,Math.max(0,Math.floor(fz))),u=Math.max(0,Math.min(1,fx-ix)),v=Math.max(0,Math.min(1,fz-iz));const a=grid[iz*(n+1)+ix],b=grid[(iz+1)*(n+1)+ix],c=grid[iz*(n+1)+ix+1],d=grid[(iz+1)*(n+1)+ix+1];let y=u+v<=1?a+(c-a)*u+(b-a)*v:d+(b-d)*(1-u)+(c-d)*(1-v);for(const f of frames)y=shapeBeckHeight(f,x,z,y);return y;};
    const support=buildStelvioRoadSupports({samples,index,groundHeight:ground,dryLandAt:(x,z)=>herriotWaterProtection(frames,x,z)<=.03});
    const audit=await auditWorldRoadContact({segment:edge,spacing:4,supports:support,bridges:frames.map(f=>({...f,from:f.station-f.deckLengthMeters/2,to:f.station+f.deckLengthMeters/2})),ground,surface:(ref,lane,out)=>surface.sample(ref,lane,out)});
    assert.equal(audit.missing,0,JSON.stringify(audit));assert.equal(audit.belowGround,0,JSON.stringify(audit));assert.equal(audit.uncovered,0,JSON.stringify(audit));assert.equal(audit.bridge,1,JSON.stringify(audit));
    assert.equal(support.filter(s=>s.segmentId===edge.id).reduce((sum,s)=>sum+s.omitted,0),0);
  }
});
