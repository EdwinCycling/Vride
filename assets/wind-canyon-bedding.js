import {makeRoadIndex} from './world-roadbed.js?v=11';
const smooth=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);};
// A broad gradual canyon floor, not a deep narrow trench under the asphalt.
// This affects the procedural mesh ONLY; the measured route elevations, geometry,
// trainer grade, water and all adjacent road corridors stay untouched.
export function shapeWindCanyonBedding({heights,gridSize,worldSize,samples,nearest,protectedLand=()=>false}){
 const road=samples.filter(p=>p.segmentId==='windy-canyon');
 if(road.length<2)return {changed:0,raised:0,lowered:0};
 const cell=worldSize/gridSize,half=worldSize*.5,w=gridSize+1,reach=330;
 const end=road.at(-1).segmentProgressMeters;
 const roadMinX=Math.min(...road.map(p=>p.x)),roadMaxX=Math.max(...road.map(p=>p.x));
 const roadMinZ=Math.min(...road.map(p=>p.z)),roadMaxZ=Math.max(...road.map(p=>p.z));
 const other=makeRoadIndex(samples.filter(p=>p.segmentId!=='windy-canyon'&&p.x>=roadMinX-reach-cell*3&&p.x<=roadMaxX+reach+cell*3&&p.z>=roadMinZ-reach-cell*3&&p.z<=roadMaxZ+reach+cell*3));
 const bx=v=>Math.min(gridSize,Math.max(0,Math.floor((v+half)/cell)));
 let changed=0,raised=0,lowered=0,maxChange=0;
 for(let iz=bx(roadMinZ-reach);iz<=bx(roadMaxZ+reach);iz++)for(let ix=bx(roadMinX-reach);ix<=bx(roadMaxX+reach);ix++){
  const x=ix*cell-half,z=iz*cell-half;
  if(protectedLand(x,z))continue;
  const n=nearest(x,z,reach);if(n?.kind!=='wind')continue;
  const d=n.d,y=n.y,m=n.segmentProgressMeters;
  const boundary=smooth(180,420,m)*(1-smooth(end-420,end-180,m));
  if(boundary<=0)continue;
  const clearance=Math.max(16,cell*Math.SQRT2+10);
  if(other.nearest(x,z,clearance))continue;
  const weight=boundary*(1-smooth(175,reach,d));
  // Hold a shallow toe across the road and nearest triangles, then increase
  // the maximum bank slope smoothly instead of the existing abrupt rock face.
  const u=Math.max(0,d-8),run=Math.max(32,cell*1.4),q=Math.max(0,u-run);
  const upper=y-.62+0.014*u+0.0030*Math.min(u,run)**2+.48*q;
  const lower=y-.62-.009*u-.00075*Math.min(u,run)**2-.18*q;
  const k=iz*w+ix,h=heights[k],target=Math.max(lower,Math.min(upper,h)),delta=(target-h)*weight;
  if(Math.abs(delta)<.01)continue;
  heights[k]=h+delta;changed++;if(delta>0)raised++;else lowered++;maxChange=Math.max(maxChange,Math.abs(delta));
 }
 return {changed,raised,lowered,maxChange,cell,reach};
}
