import {HELD_ALBULA_GRAPH as WORLD_MAP_GRAPH} from './held-connector-fixture.mjs';
import {buildWorldRouteGeometry} from '../../assets/world-route-geometry.js';
import assert from 'node:assert/strict';
const graph=buildWorldRouteGeometry(WORLD_MAP_GRAPH),size=100,grid=new Map();
const k=(x,z)=>Math.floor(x/size)+','+Math.floor(z/size);
function add(a,b,edge){let x0=Math.floor(Math.min(a[0],b[0])/size),x1=Math.floor(Math.max(a[0],b[0])/size),z0=Math.floor(Math.min(a[1],b[1])/size),z1=Math.floor(Math.max(a[1],b[1])/size);let seg={a,b,edge};for(let x=x0;x<=x1;x++)for(let z=z0;z<=z1;z++){let id=x+','+z;if(!grid.has(id))grid.set(id,[]);grid.get(id).push(seg);}}
for(const e of graph.segments.filter(e=>!e.id.startsWith('albula-')))for(let i=1;i<e.mapPoints.length;i++)add(e.mapPoints[i-1],e.mapPoints[i],e.id);
function near(a,b){const segs=new Set();for(let x=Math.floor(Math.min(a[0],b[0])/size)-1;x<=Math.floor(Math.max(a[0],b[0])/size)+1;x++)for(let z=Math.floor(Math.min(a[1],b[1])/size)-1;z<=Math.floor(Math.max(a[1],b[1])/size)+1;z++)for(const p of grid.get(x+','+z)??[])segs.add(p);return segs;}
function intersects(a,b,c,d){let r=[b[0]-a[0],b[1]-a[1]],s=[d[0]-c[0],d[1]-c[1]],den=r[0]*s[1]-r[1]*s[0];if(Math.abs(den)<1e-10)return null;let q=[c[0]-a[0],c[1]-a[1]],u=(q[0]*s[1]-q[1]*s[0])/den,v=(q[0]*r[1]-q[1]*r[0])/den;return u>=-1e-8&&u<=1+1e-8&&v>=-1e-8&&v<=1+1e-8?Math.max(0,Math.min(1,u)):null;}
function pointToSegment(p,a,b){let dx=b[0]-a[0],dz=b[1]-a[1],t=Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dz)/(dx*dx+dz*dz||1)));return Math.hypot(p[0]-a[0]-t*dx,p[1]-a[1]-t*dz);}
const hits=[],min=[];
for(const e of graph.segments.filter(e=>e.id.startsWith('albula-'))){const ps=e.mapPoints;let chain=0,best=Infinity,bestAt=0,bestEdge=null;for(let i=1;i<ps.length;i++){const a=ps[i-1],b=ps[i],l=Math.hypot(b[0]-a[0],b[1]-a[1]);for(const x of near(a,b)){const t=intersects(a,b,x.a,x.b);if(t!==null&&!(e.id==='albula-world-approach'&&chain+l*t<.02))hits.push({edge:e.id,other:x.edge,chainM:chain+l*t});if(e.id==='albula-world-approach'&&chain<100)continue;const d=Math.min(pointToSegment(a,x.a,x.b),pointToSegment(b,x.a,x.b),pointToSegment(x.a,a,b),pointToSegment(x.b,a,b));if(d<best){best=d;bestAt=chain;bestEdge=x.edge;}}chain+=l;}min.push({edge:e.id,clearanceM:Number.isFinite(best)?+best.toFixed(2):'>100',chainM:+bestAt.toFixed(1),other:bestEdge});}
console.log(JSON.stringify({intersections:hits,minimumCentrelineClearance:min},null,2));
assert.equal(hits.length,0,'New Albula geometry must not cross existing road centre-lines except the Stelvio gateway');
assert(min.every(r=>typeof r.clearanceM==='string'||r.clearanceM>12),'Minimum plan-view centreline buffer outside gateway');