import {DARROWBY_CROSSROADS_SITES,DARROWBY_CROSSROADS_WALLS} from '../assets/james-herriot-darrowby-crossroads-plan.mjs';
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
const source=HERRIOT_EDGES.find(e=>e.id==='herriot-askrigg-road');
const graph=buildWorldRouteGeometry(WORLD_MAP_GRAPH),roads=graph.segments.filter(e=>e.id.startsWith('herriot-')),edge=roads.find(e=>e.id===source.id);
const samplers=new Map(),heightAt=(p,m)=>{if(!samplers.has(p))samplers.set(p,createElevationProfileSampler(p));return samplers.get(p)(m);};
const samples=makeRoadSamples(roads,heightAt),frames=herriotCrossingFrames(samples),at=sourceSampler(samples),hash=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');

test('Askrigg hamlet and Darrowby junction source axis and access frames are preserved',()=>{
  assert.equal(hash(edge.mapPoints.slice(0,68)),'61db41e3dd241ace4e86c611a14e4b9fb4d5609e1806fce2ce775dc9b1e5c5a6');
  // Old Darrowby arm from source station1755.2398 to1999.8714 is unchanged.
  const suffixCount=(()=>{let n=1,l=0;for(let i=edge.mapPoints.length-1;i>0;i--){const a=edge.mapPoints[i],b=edge.mapPoints[i-1];l+=Math.hypot(a[0]-b[0],a[1]-b[1]);if(l>244.63163916834+.00001)break;n++;}return n;})();
  assert.equal(hash(edge.mapPoints.slice(-suffixCount)),'5353d74f069b8802b1c3f6e7c9706358312eef13ae743f12af8036a3e2107cba');
  const owners=[[44,-15572.780929629042,311.4979116729008,-14915.443607188316,.6456261083935858,.7636536702986202],[64,-15559.70362861998,310.85538681500486,-14900.311852580855,.6609797340954816,.7504037520662236],[72,-15554.397373558908,310.5821954367161,-14894.324913868177,.6653256995625565,.7465532221493623],[83,-15547.05264531219,310.1866463084732,-14886.136228199302,.6697751247871785,.7425639920009047],[95,-15538.995601265835,309.73059982194957,-14877.243318604176,.6726682002294425,.739944249521599],[105,-15532.263009449402,309.32891622335234,-14869.849254006826,.6735843237145773,.7391103833974838],[112.5,-15527.21124044409,309.0087599927106,-14864.30582282271,.6733841831941335,.7392927308069311],[126,-15518.133052410241,308.37728232856296,-14854.314009257729,.6710858998928712,.7413796024743162],[128,-15516.791081549527,308.27662269032265,-14852.831068309722,.6705474295292726,.741866662380569],[148,-15503.45728464165,307.13901615918576,-14837.924519988668,.661856813326724,.7496302813073882],[151,-15501.474292588136,306.9532049986515,-14835.673358264887,.660042163210526,.7512285556236326],[165,-15492.30199278511,306.054297046004,-14825.096701277595,.6496642504542349,.7602212583726775],[edge.lengthMeters-54,-15020.29466174817,222.44852418189865,-13249.856725169006,.5207519624753331,.8537080259538911],[edge.lengthMeters-43,-15014.936119958093,222.45900420991595,-13240.25356999099,.4528198931281773,.8916020100848732]];
  for(const [m,...expected] of owners){const p=at(edge.id,m);for(const [i,key] of ['x','y','z','tx','tz'].entries())assert.ok(Math.abs(p[key]-expected[i])<1e-5,`Owner ${m} ${key}`);}
  const west=DARROWBY_CROSSROADS_SITES.find(p=>p.anchor==='darrowby-crossroads-askrigg-west'),east=DARROWBY_CROSSROADS_SITES.find(p=>p.anchor==='darrowby-crossroads-askrigg-east');
  assert.equal(west.station,source.lengthMeters-43);assert.equal(east.station,source.lengthMeters-54);assert.equal(DARROWBY_CROSSROADS_WALLS.find(p=>p[4]==='askrigg-wall')[1],west.station);
});

test('Askrigg true contour fits both directions below 10%, with no crossings or nearby protected pad',()=>{
  assert.ok(source.lengthMeters>2650&&source.lengthMeters<2750);assert.equal(source.from,'herriot-askrigg');assert.equal(source.to,'herriot-darrowby');
  for(const direction of [1,-1]){const result=measureHerriotGrades(source,direction);assert.ok(result.peakPercent<9.8);assert.equal(result.thresholds[10].meters,0);}
  let m=0,minPad=Infinity,minRadius=Infinity;const stations=[0],shift=source.lengthMeters-1999.8714295691807;for(let i=1;i<edge.mapPoints.length;i++){
    const a=edge.mapPoints[i-1],p=edge.mapPoints[i];m+=Math.hypot(p[0]-a[0],p[1]-a[1]);stations.push(m);
    assert.ok(Math.abs(heightAt(edge.elevationProfile,m)-herriotRelief(...p))<7,`Cut/fill at ${m}`);
    if(m>208.49074378016465&&m<1755.2397904008476+shift)for(const pad of HERRIOT_PADS)minPad=Math.min(minPad,Math.hypot(p[0]-pad.x,p[1]-pad.z));
  }
  assert.ok(minPad>80);const points=edge.mapPoints;
  for(let i=1;i<points.length-1;i++){const [a,b,c]=points.slice(i-1,i+2),ab=Math.hypot(b[0]-a[0],b[1]-a[1]),bc=Math.hypot(c[0]-b[0],c[1]-b[1]),ac=Math.hypot(c[0]-a[0],c[1]-a[1]),t=Math.abs((b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]));if(t>1e-8)minRadius=Math.min(minRadius,ab*bc*ac/(2*t));
    for(let j=i+1;j<points.length;j++)if(stations[j]-stations[i]>65)assert.ok(Math.hypot(b[0]-points[j][0],b[1]-points[j][1])>55,'Nonadjacent route overlap');}
  assert.ok(minRadius>18.9);let otherClear=Infinity;for(let i=1;i<points.length-1;i++){if(stations[i]<208.49074378016465||stations[i]>1755.2397904008476+shift)continue;for(const road of roads.filter(e=>e.id!==edge.id))for(const p of road.mapPoints)otherClear=Math.min(otherClear,Math.hypot(points[i][0]-p[0],points[i][1]-p[1]));}assert.ok(otherClear>150,`Nearby other route ${otherClear}`);
});
test('Askrigg physical ribbon remains supported on actual relief proxy grids',async()=>{
  const index=makeRoadIndex(samples),layout=createWorldRoadLayout(edge,heightAt),surface=createWorldRideSurface(new Map([[edge.id,layout]]));
  const natural=(x,z)=>{const raw=herriotRelief(x,z),n=index.nearest(x,z,110);if(!n)return raw;const t=Math.max(0,Math.min(1,(n.d-18)/92)),k=t*t*(3-2*t);return (n.y-.6)*(1-k)+raw*k;};
  for(const step of [40,58,80]){
    const n=Math.ceil(5000/step),size=n*step,cx=-15100,cz=-14300,origin=-size/2,grid=new Float32Array((n+1)**2);
    for(let z=0;z<=n;z++)for(let x=0;x<=n;x++)grid[z*(n+1)+x]=natural(cx+origin+x*step,cz+origin+z*step);
    fitRoadbed({heights:grid,gridSize:n,worldSize:size,samples:samples.map(p=>({...p,x:p.x-cx,z:p.z-cz}))});
    const ground=(x,z)=>{const fx=(x-cx-origin)/step,fz=(z-cz-origin)/step,ix=Math.min(n-1,Math.max(0,Math.floor(fx))),iz=Math.min(n-1,Math.max(0,Math.floor(fz))),u=Math.max(0,Math.min(1,fx-ix)),v=Math.max(0,Math.min(1,fz-iz));const a=grid[iz*(n+1)+ix],b=grid[(iz+1)*(n+1)+ix],c=grid[iz*(n+1)+ix+1],d=grid[(iz+1)*(n+1)+ix+1];let y=u+v<=1?a+(c-a)*u+(b-a)*v:d+(b-d)*(1-u)+(c-d)*(1-v);for(const f of frames)y=shapeBeckHeight(f,x,z,y);return y;};
    const support=buildStelvioRoadSupports({samples,index,groundHeight:ground,dryLandAt:(x,z)=>herriotWaterProtection(frames,x,z)<=.03});
    const audit=await auditWorldRoadContact({segment:edge,spacing:4,supports:support,bridges:frames.map(f=>({...f,from:f.station-f.deckLengthMeters/2,to:f.station+f.deckLengthMeters/2})),ground,surface:(ref,lane,out)=>surface.sample(ref,lane,out)});
    assert.equal(audit.missing,0,JSON.stringify(audit));assert.equal(audit.belowGround,0,JSON.stringify(audit));assert.equal(audit.uncovered,0,JSON.stringify(audit));assert.equal(audit.bridge,0,JSON.stringify(audit));
    assert.equal(support.filter(s=>s.segmentId===edge.id).reduce((sum,s)=>sum+s.omitted,0),0);
  }
});
