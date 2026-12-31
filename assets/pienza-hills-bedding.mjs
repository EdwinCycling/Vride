import {makeRoadIndex} from './world-roadbed.js?v=11';
const smooth=(a,b,x)=>{const u=Math.max(0,Math.min(1,(x-a)/(b-a)));return u*u*(3-2*u);};
const TUSCAN= new Set(['pienza-route','pienza-close','border-start-to-pienza-low','border-finish-to-pienza-low','bay-to-pienza-high']);
// Synthetic Tuscan landscape only. Never change a sourced road, grade, or terrain
// dataset. The broad hill shoulder joins the existing ground gradually instead of
// its previous ~110m narrow ridge. Other world roads retain their protected ground.
export function shapePienzaHills({heights,gridSize,worldSize,samples,reach=1550,slope=.16}){
 const step=worldSize/gridSize,half=worldSize/2,stride=gridSize+1,clamp=x=>Math.max(0,Math.min(gridSize,x));
 const targets=samples.filter(p=>TUSCAN.has(p.segmentId)&&Number.isFinite(p.y));
 if(targets.length<2)return {changed:0,maxRaise:0,protectedVertices:0};
 const foreign=makeRoadIndex(samples.filter(p=>!TUSCAN.has(p.segmentId)),96);
 const gridCandidates=new Float32Array(heights.length);gridCandidates.fill(Infinity);
 const targetY=new Float32Array(heights.length);
 // Sample the full road at its existing physical station; a compact stamp set
 // avoids doing a 1.5km road search for every terrain vertex on the planet.
 let last=null,stamps=0;
 for(let t=0;t<targets.length;t++){
  const p=targets[t],next=targets[t+1];
  if(last&&last.segmentId===p.segmentId&&next?.segmentId===p.segmentId&&p.segmentProgressMeters-last.segmentProgressMeters<Math.max(24,step*.75))continue;
  last=p;stamps++;if(p.y<15)continue;
  const ix0=clamp(Math.floor((p.x-reach+half)/step)),ix1=clamp(Math.ceil((p.x+reach+half)/step));
  const iz0=clamp(Math.floor((p.z-reach+half)/step)),iz1=clamp(Math.ceil((p.z+reach+half)/step));
  for(let iz=iz0;iz<=iz1;iz++)for(let ix=ix0;ix<=ix1;ix++){
   const k=iz*stride+ix,d=Math.hypot(ix*step-half-p.x,iz*step-half-p.z);
   if(d>=reach||d>=gridCandidates[k])continue;gridCandidates[k]=d;
   targetY[k]=p.y-1.6-slope*Math.max(0,d-17);
  }
 }
 const guard=Math.max(70,Math.SQRT2*step+12);let changed=0,maxRaise=0,protectedVertices=0;
 for(let k=0;k<heights.length;k++){
  const d=gridCandidates[k];if(!Number.isFinite(d)||!Number.isFinite(heights[k]))continue;
  const ix=k%stride,iz=Math.floor(k/stride),x=ix*step-half,z=iz*step-half;
  const other=foreign.nearest(x,z,guard+200);
  if(other?.d<=guard){protectedVertices++;continue;}
  // Fade both outer shoulders and approach around unrelated roads; the original
  // ground/road contact in the protected strip remains byte-identical.
  const foreignWeight=other?smooth(guard,guard+200,other.d):1;
  let cap=targetY[k];if(other)cap=Math.min(cap,other.y-1.0+.32*Math.max(0,other.d-guard));
  const weight=(1-smooth(reach*.48,reach,d))*foreignWeight;
  const rise=Math.max(0,cap-heights[k])*weight;
  if(rise>.05){heights[k]+=rise;changed++;maxRaise=Math.max(maxRaise,rise);}
 }
 return {changed,maxRaise,protectedVertices,stamps,reach,slope,guard,routeGeometryChanged:false,authoredTerrainOnly:true};
}
// The relocated fictional Pienza loop must be inland, not a narrow causeway in
// the existing ocean. This bounded regional land envelope is authored scenery,
// derived solely from the loop footprint; it leaves western coastal routes intact.
export function createPienzaRegion(samples){
 const core=samples.filter(p=>p.segmentId==='pienza-route'||p.segmentId==='pienza-close');
 if(core.length<2)return {shore:(x,base)=>base,height:(x,z,base)=>base};
 const minX=Math.min(...core.map(p=>p.x)),maxX=Math.max(...core.map(p=>p.x));
 const minZ=Math.min(...core.map(p=>p.z)),maxZ=Math.max(...core.map(p=>p.z));
 const outside=(v,a,b)=>Math.max(a-v,0,v-b);
 const range=2700;
 return {
  shore(x,base){const w=1-smooth(500,range,outside(x,minX,maxX));return base+Math.max(0,maxZ+2500-base)*w;},
  height(x,z,base){const d=Math.hypot(outside(x,minX,maxX),outside(z,minZ,maxZ));const w=1-smooth(180,range,d);
   const rolling=128+38*Math.sin(x/610+z/920)+19*Math.cos(z/460-x/800)+14*Math.sin(x/260)*Math.cos(z/350);
   return base+Math.max(0,rolling-base)*w;
  }
 };
}
// Locally connect the lower and upper synthetic Tuscan routes through the same
// valley. A raise-only shoulder cannot repair a >100 m procedural hill above
// both road levels. Use both signed cut and fill, governed by the lower of all
// road slope envelopes, so no abrupt nearest-road switch creates a cliff.
const TUSCAN_VALLEY_IDS=new Set(['border-finish-to-pienza-low','border-start-to-pienza-low']);
export function shapeTuscanConnectorValley({heights,gridSize,worldSize,samples,reach=1050,slope=.29}){
 const step=worldSize/gridSize,half=worldSize/2,stride=gridSize+1,clamp=x=>Math.max(0,Math.min(gridSize,x));
 const core=samples.filter(p=>p.segmentId==='border-finish-to-pienza-low'&&p.segmentProgressMeters>=5300&&p.segmentProgressMeters<=7700);
 if(core.length<2)return {changed:0,maxCut:0,maxFill:0,protectedVertices:0};
 const focus=makeRoadIndex(core,96),foreign=makeRoadIndex(samples.filter(p=>!TUSCAN_VALLEY_IDS.has(p.segmentId)),96);
 const minX=Math.min(...core.map(p=>p.x))-reach,maxX=Math.max(...core.map(p=>p.x))+reach,minZ=Math.min(...core.map(p=>p.z))-reach,maxZ=Math.max(...core.map(p=>p.z))+reach;
 const candidates=samples.filter(p=>TUSCAN_VALLEY_IDS.has(p.segmentId)&&p.x>=minX-reach&&p.x<=maxX+reach&&p.z>=minZ-reach&&p.z<=maxZ+reach&&Number.isFinite(p.y));
 // Stamp vertices only once per ~20 metres of road. Bounds are local and the
 // min/max envelopes are continuous (even when different road levels overlap).
 const bounds={ix0:clamp(Math.floor((minX+half)/step)),ix1:clamp(Math.ceil((maxX+half)/step)),iz0:clamp(Math.floor((minZ+half)/step)),iz1:clamp(Math.ceil((maxZ+half)/step))};
 const width=bounds.ix1-bounds.ix0+1,height=bounds.iz1-bounds.iz0+1,cap=new Float32Array(width*height),floor=new Float32Array(width*height);cap.fill(Infinity);floor.fill(-Infinity);
 let previous=null;
 for(let t=0;t<candidates.length;t++){
  const p=candidates[t],next=candidates[t+1];if(previous&&previous.segmentId===p.segmentId&&next?.segmentId===p.segmentId&&p.segmentProgressMeters-previous.segmentProgressMeters<Math.max(12,step*.35))continue;previous=p;
  const ix0=Math.max(bounds.ix0,Math.floor((p.x-reach+half)/step)),ix1=Math.min(bounds.ix1,Math.ceil((p.x+reach+half)/step)),iz0=Math.max(bounds.iz0,Math.floor((p.z-reach+half)/step)),iz1=Math.min(bounds.iz1,Math.ceil((p.z+reach+half)/step));
  for(let iz=iz0;iz<=iz1;iz++)for(let ix=ix0;ix<=ix1;ix++){
   const d=Math.hypot(ix*step-half-p.x,iz*step-half-p.z);if(d>reach)continue;
   const k=(iz-bounds.iz0)*width+ix-bounds.ix0,spread=slope*Math.max(0,d-8),road=p.y-1.0;
   cap[k]=Math.min(cap[k],road+spread);floor[k]=Math.max(floor[k],road-spread);
  }
 }
 const guard=Math.max(70,Math.SQRT2*step+12);let changed=0,maxCut=0,maxFill=0,protectedVertices=0;
 for(let iz=bounds.iz0;iz<=bounds.iz1;iz++)for(let ix=bounds.ix0;ix<=bounds.ix1;ix++){
  const k=(iz-bounds.iz0)*width+ix-bounds.ix0,i=iz*stride+ix,x=ix*step-half,z=iz*step-half;
  if(!Number.isFinite(cap[k])||!Number.isFinite(heights[i]))continue;
  const near=focus.nearest(x,z,reach);if(!near)continue;
  const other=foreign.nearest(x,z,guard+200);if(other?.d<=guard){protectedVertices++;continue;}
  const weight=(1-smooth(reach*.56,reach,near.d))*(other?smooth(guard,guard+200,other.d):1);
  const target=Math.min(cap[k],Math.max(floor[k],heights[i]));const delta=(target-heights[i])*weight;
  if(Math.abs(delta)>.05){heights[i]+=delta;changed++;maxCut=Math.max(maxCut,-delta);maxFill=Math.max(maxFill,delta);}
 }
 return {changed,maxCut,maxFill,protectedVertices,reach,slope,guard,routeGeometryChanged:false,authoredTerrainOnly:true};
}

// The 15.44 km saddle view exposes a narrow cut through the older procedural
// hills. Soften the synthetic Pienza valley approach, not the road elevation.
// A low envelope of the existing road is continuous even at curved stations;
// signed cuts only, with the original height preserved around every other road.
export function shapePienzaValleyShoulders({heights,gridSize,worldSize,samples,from=1400,to=5000,reach=860,slope=.25}){
 const step=worldSize/gridSize,half=worldSize/2,stride=gridSize+1,clamp=x=>Math.max(0,Math.min(gridSize,x));
 const core=samples.filter(p=>p.segmentId==='pienza-route'&&p.segmentProgressMeters>=from&&p.segmentProgressMeters<=to&&Number.isFinite(p.y));
 if(core.length<2)return {changed:0,maxCut:0,protectedVertices:0};
 const focus=makeRoadIndex(core,96),foreign=makeRoadIndex(samples.filter(p=>p.segmentId!=='pienza-route'||p.segmentProgressMeters<from||p.segmentProgressMeters>to).map(p=>p.segmentId==='pienza-route'?{...p,segmentId:p.segmentProgressMeters<from?'pienza-route-before-cut':'pienza-route-after-cut'}:p),96),guard=Math.max(70,Math.SQRT2*step+12);
 const bounds={ix0:clamp(Math.floor((Math.min(...core.map(p=>p.x))-reach+half)/step)),ix1:clamp(Math.ceil((Math.max(...core.map(p=>p.x))+reach+half)/step)),iz0:clamp(Math.floor((Math.min(...core.map(p=>p.z))-reach+half)/step)),iz1:clamp(Math.ceil((Math.max(...core.map(p=>p.z))+reach+half)/step))};
 const width=bounds.ix1-bounds.ix0+1,height=bounds.iz1-bounds.iz0+1,cap=new Float32Array(width*height);cap.fill(Infinity);
 let previous=null;
 for(const p of core){if(previous&&p.segmentProgressMeters-previous.segmentProgressMeters<Math.max(12,step*.35)&&p!==core.at(-1))continue;previous=p;
  const ix0=Math.max(bounds.ix0,Math.floor((p.x-reach+half)/step)),ix1=Math.min(bounds.ix1,Math.ceil((p.x+reach+half)/step)),iz0=Math.max(bounds.iz0,Math.floor((p.z-reach+half)/step)),iz1=Math.min(bounds.iz1,Math.ceil((p.z+reach+half)/step));
  for(let iz=iz0;iz<=iz1;iz++)for(let ix=ix0;ix<=ix1;ix++){
   const d=Math.hypot(ix*step-half-p.x,iz*step-half-p.z);if(d>reach)continue;
   const k=(iz-bounds.iz0)*width+ix-bounds.ix0;cap[k]=Math.min(cap[k],p.y+.15+slope*Math.max(0,d-8));
  }
 }
 let changed=0,maxCut=0,protectedVertices=0;
 for(let iz=bounds.iz0;iz<=bounds.iz1;iz++)for(let ix=bounds.ix0;ix<=bounds.ix1;ix++){
  const k=(iz-bounds.iz0)*width+ix-bounds.ix0,i=iz*stride+ix,x=ix*step-half,z=iz*step-half;
  if(!Number.isFinite(cap[k])||!Number.isFinite(heights[i]))continue;
  const near=focus.nearest(x,z,reach);if(!near)continue;
  const other=foreign.nearest(x,z,guard+200);if(other?.d<=guard){protectedVertices++;continue;}
  const endWeight=smooth(from,from+700,near.segmentProgressMeters)*(1-smooth(to-700,to,near.segmentProgressMeters));
  const weight=endWeight*(1-smooth(reach*.56,reach,near.d))*(other?smooth(guard,guard+200,other.d):1);
  const cut=Math.max(0,heights[i]-cap[k])*weight;if(cut>.05){heights[i]-=cut;changed++;maxCut=Math.max(maxCut,cut);}
 }
 return {changed,maxCut,protectedVertices,reach,slope,guard,routeGeometryChanged:false,authoredTerrainOnly:true};
}
