import {test} from 'node:test';
import assert from 'node:assert/strict';
import {WORLD_MAP_GRAPH} from '../assets/world-map-graph.js';
import {buildWorldRouteGeometry,routePolylineLength} from '../assets/world-route-geometry.js';
function pd(p,a,b){const x=b[0]-a[0],z=b[1]-a[1],t=Math.max(0,Math.min(1,((p[0]-a[0])*x+(p[1]-a[1])*z)/(x*x+z*z||1)));return Math.hypot(p[0]-a[0]-t*x,p[1]-a[1]-t*z)}
test('synthetic valley detour is honest, smooth, and separated from Leuven',()=>{
 const g=buildWorldRouteGeometry(WORLD_MAP_GRAPH),q=g.segments.find(e=>e.id==='stelvio-valley-return'),p=g.segments.find(e=>e.id==='leuven-city-route');
 assert.ok(Math.abs(routePolylineLength(q.mapPoints)-q.lengthMeters)<.01);
 assert.ok(q.lengthMeters>13500&&q.lengthMeters<13700);
 assert.deepEqual(q.elevationProfile.map(x=>x[1]),[827.1,730,630,530,410,300,180,101]);
 for(let k=1;k<q.elevationProfile.length;k++){const a=q.elevationProfile[k-1],b=q.elevationProfile[k];assert.ok(Math.abs(100*(b[1]-a[1])/(b[0]-a[0]))<9);}
 let min=Infinity,station=0,maxAngle=0;
 for(let i=1;i<q.mapPoints.length;i++){
  const a=q.mapPoints[i-1],b=q.mapPoints[i];station+=Math.hypot(b[0]-a[0],b[1]-a[1]);
  if(i<q.mapPoints.length-1){const c=q.mapPoints[i+1],ux=b[0]-a[0],uz=b[1]-a[1],vx=c[0]-b[0],vz=c[1]-b[1];maxAngle=Math.max(maxAngle,Math.abs(Math.atan2(ux*vz-uz*vx,ux*vx+uz*vz)*180/Math.PI));}
  if(station<8350)continue;for(let j=1;j<p.mapPoints.length;j++)min=Math.min(min,pd(b,p.mapPoints[j-1],p.mapPoints[j]));
 }
 assert.ok(maxAngle<3,`heading step ${maxAngle}`);assert.ok(min>200,`Leuven clearance ${min}`);
});
