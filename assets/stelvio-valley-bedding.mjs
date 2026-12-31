import {makeRoadIndex} from './world-roadbed.js?v=11';
const smooth=(a,b,x)=>{const u=Math.max(0,Math.min(1,(x-a)/(b-a)));return u*u*(3-2*u);};
// Authored terrain only, for the fictional Stelvio return. Never replace the
// imported longitudinal profile or infer a surveyed road deck. The older base
// algorithm raises only climb/ridge edges, producing a knife-edge descent.
export function shapeStelvioValleyBedding({heights,gridSize,worldSize,samples,from=1800,to=5300,reach=950,slope=.44}) {
 const target=samples.filter(p=>p.segmentId==='stelvio-valley-return'&&p.segmentProgressMeters>=from-80&&p.segmentProgressMeters<=to+80);
 if(target.length<2)return {changed:0,maxRaise:0,protectedVertices:0};
 const others=makeRoadIndex(samples.filter(p=>p.segmentId!=='stelvio-valley-return'),96),index=makeRoadIndex(target,96);
 const step=worldSize/gridSize,half=worldSize/2,stride=gridSize+1,clamp=x=>Math.max(0,Math.min(gridSize,x));
 const x0=clamp(Math.floor((Math.min(...target.map(p=>p.x))-reach+half)/step));
 const x1=clamp(Math.ceil((Math.max(...target.map(p=>p.x))+reach+half)/step));
 const z0=clamp(Math.floor((Math.min(...target.map(p=>p.z))-reach+half)/step));
 const z1=clamp(Math.ceil((Math.max(...target.map(p=>p.z))+reach+half)/step));
 const guard=Math.max(65,Math.SQRT2*step+12);
 let changed=0,maxRaise=0,protectedVertices=0;
 for(let iz=z0;iz<=z1;iz++)for(let ix=x0;ix<=x1;ix++){
   const x=ix*step-half,z=iz*step-half,k=iz*stride+ix,n=index.nearest(x,z,reach);
   if(!n||!Number.isFinite(heights[k]))continue;
   const s=n.segmentProgressMeters,stationWeight=smooth(from,from+420,s)*(1-smooth(to-420,to,s));
   if(stationWeight===0)continue;
   const d=n.d,weight=stationWeight*(1-smooth(reach*.56,reach,d));
   // Broad shoulder blends into a plausible valley flank instead of a thin cliff.
   const targetY=n.y-1.0-slope*Math.max(0,d-20);
   const other=others.nearest(x,z,reach+150);
   if(other?.d<=guard){protectedVertices++;continue;}
   let cap=targetY;
   if(other)cap=Math.min(cap,other.y-.6+.39*Math.max(0,other.d-guard));
   const increase=Math.max(0,cap-heights[k])*weight;
   if(increase>.05){heights[k]+=increase;changed++;maxRaise=Math.max(maxRaise,increase);}
 }
 return {changed,maxRaise,protectedVertices,from,to,reach,slope,guard,routeGeometryChanged:false,authoredTerrainOnly:true};
}
