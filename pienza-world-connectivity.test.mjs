import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { WORLD_MAP_GRAPH } from './assets/world-map-graph.js';
import { WORLD_GPX_ROUTES } from './assets/world-gpx-route-data.js';
import { buildWorldRouteGeometry } from './assets/world-route-geometry.js';
import { WORLD_CIRCUITS, compileWorldCircuit } from './assets/world-circuits.js';
const native=buildWorldRouteGeometry(WORLD_MAP_GRAPH),links=['bay-to-pienza-high','border-finish-to-pienza-low','border-start-to-pienza-low','border-start-outbound-to-pienza','border-pienza-common-tail','border-pienza-common-north','border-pienza-entry-south','border-pienza-return-south','border-return-north-branch','border-grand-return-to-flanders','flanders-ridge-to-border-start'];
const raw=new Map(WORLD_MAP_GRAPH.segments.map(x=>[x.id,x]));
function cross(a,b,c,d){const z=(p,q,r)=>(q[0]-p[0])*(r[1]-p[1])-(q[1]-p[1])*(r[0]-p[0]);const a1=z(a,b,c),a2=z(a,b,d),b1=z(c,d,a),b2=z(c,d,b);return a1*a2<0&&b1*b2<0;}
function pointSegment(p,a,b){const dx=b[0]-a[0],dy=b[1]-a[1],q=dx*dx+dy*dy,t=q?Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/q)):0;return Math.hypot(p[0]-a[0]-t*dx,p[1]-a[1]-t*dy);}
function mapCrossings(link){let n=0;for(const e of WORLD_MAP_GRAPH.segments){if(e.id===link.id||[link.from,link.to].some(id=>e.from===id||e.to===id))continue;for(let i=1;i<link.mapPoints.length;i++)for(let j=1;j<e.mapPoints.length;j++)if(cross(link.mapPoints[i-1],link.mapPoints[i],e.mapPoints[j-1],e.mapPoints[j]))n++;}return n;}
function runtimeClearance(link){const cell=50,grid=new Map(),skip=new Set(native.segments.filter(e=>e.id!==link.id&&[link.from,link.to].some(id=>e.from===id||e.to===id)).map(e=>e.id));for(const e of native.segments.filter(e=>e.id!==link.id&&!skip.has(e.id))){for(let i=0;i<e.mapPoints.length;i+=3){const p=e.mapPoints[i],key=`${Math.floor(p[0]/cell)},${Math.floor(p[1]/cell)}`;if(!grid.has(key))grid.set(key,[]);grid.get(key).push(p);}}let min=Infinity;for(let i=0;i<link.mapPoints.length;i+=3){const p=link.mapPoints[i],progress=i/(link.mapPoints.length-1)*link.lengthMeters;if(Math.min(progress,link.lengthMeters-progress)<150)continue;const x=Math.floor(p[0]/cell),y=Math.floor(p[1]/cell);for(let dx=-2;dx<=2;dx++)for(let dy=-2;dy<=2;dy++)for(const q of grid.get(`${x+dx},${y+dy}`)||[])min=Math.min(min,Math.hypot(p[0]-q[0],p[1]-q[1]));}return min;}
test('non-Pienza GPX finish world positions retain the legacy start-plus-recorded-offset mapping',()=>{
 for(const route of WORLD_GPX_ROUTES.filter(item=>item.id!=='pienza')){
  const stem=route.id.replace(/[A-Z]/g,letter=>`-${letter.toLowerCase()}`);
  const start=WORLD_MAP_GRAPH.nodes.find(node=>node.id===`${stem}-start`);
  const finish=WORLD_MAP_GRAPH.nodes.find(node=>node.id===`${stem}-finish`);
  const expected=[start.worldPosition[0]+route.geometryPoints.at(-1)[0],start.worldPosition[1]+route.geometryPoints.at(-1)[1]];
  assert.deepEqual(finish.worldPosition,expected,`${route.id} finish world position`);
 }
});

test('new gateway edges attach exact nodes and all Pienza combo circuits remain connected',()=>{for(const id of links){const l=raw.get(id);assert.ok(l);const a=WORLD_MAP_GRAPH.nodes.find(n=>n.id===l.from),b=WORLD_MAP_GRAPH.nodes.find(n=>n.id===l.to);assert.ok(a&&b);assert.ok(Math.hypot(l.mapPoints[0][0]-a.x,l.mapPoints[0][1]-a.y)<.05);assert.ok(Math.hypot(l.mapPoints.at(-1)[0]-b.x,l.mapPoints.at(-1)[1]-b.y)<.05);}for(const id of ['pienza','pienza-reverse','borderlands-pienza-duo','stelvio-pienza-xl','total-all','four-gpx-grand-tour']){const c=WORLD_CIRCUITS.find(x=>x.id===id);assert.equal(compileWorldCircuit(native,c).closed,true,id);}});
test('new gateway map lines have no non-junction crossings',()=>{for(const id of links)assert.equal(mapCrossings(raw.get(id)),0,id);});
test('new gateway runtime paths clear non-incident roads after their junction approaches',()=>{for(const id of links){const l=native.segments.find(x=>x.id===id),d=runtimeClearance(l);assert.ok(d>5,`${id} clearance=${d}`);}});
test('map viewport contains the relocated loop and all new links',()=>{assert.match(fs.readFileSync(new URL('./assets/world-map-graph.js',import.meta.url),'utf8'),/viewBox="0 0 1580 820"/);for(const id of links){const p=raw.get(id).mapPoints;assert.ok(Math.min(...p.map(x=>x[0]))>=0);assert.ok(Math.max(...p.map(x=>x[0]))<=1580);assert.ok(Math.min(...p.map(x=>x[1]))>=0);assert.ok(Math.max(...p.map(x=>x[1]))<=820);}});
