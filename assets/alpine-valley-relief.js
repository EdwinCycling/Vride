// Visual-only Alpine Valley relief transfer. Source scales match standalone
// Alpine Valley's ridged 300 m / 75 m and FBM 420 m ground recipe in ride.html.
const ALPINE_EDGES=Object.freeze(['stelvio-ai-climb','stelvio-ridge-continuation']);
export const ALPINE_VALLEY_PILOT_EDGES=ALPINE_EDGES;
const allow=new Set(ALPINE_EDGES),REACH=1300;
const smooth=(a,b,x)=>{const u=Math.max(0,Math.min(1,(x-a)/(b-a)));return u*u*(3-2*u);};
export function alpineValleyReliefOffset(x,z,{fbm,ridged}){
 // Only zero-centred landforms transfer; the standalone route's peak height
 // and large base/RGB changes must not be added on top of existing Stelvio.
 const massif=(fbm(x/420+40,z/420,5)-.486)*226;
 const folded=(ridged(x/300+11,z/300+5,4)-.30)*206;
 const gullies=(ridged(x/75,z/75,3)-.30)*47;
 return Math.max(-112,Math.min(127,massif+folded+gullies));
}
export function applyAlpineValleyRelief({heights,gridSize,worldSize,samples,nearest,protectedLand=()=>false,noise}){
 const step=worldSize/gridSize,half=worldSize/2,stride=gridSize+1;
 const anchors=[];
 for(const a of samples){
  if(!allow.has(a.segmentId)||!Number.isFinite(a.x+a.z+a.y))continue;
  const prev=anchors.at(-1);
  if(prev&&prev.segmentId===a.segmentId&&a.segmentProgressMeters-prev.segmentProgressMeters<72)continue;
  anchors.push(a);
 }
 const protectedDistance=Math.max(120,step*Math.SQRT2+10);
 const counts={anchors:anchors.length,touched:0,raised:0,lowered:0,maxUp:0,maxDown:0,protectedDistance,minAnchorDistance:Infinity,maxAnchorDistance:0};
 if(!anchors.length)return {...counts,minAnchorDistance:null};
 // Small packed raster of distances into one bounded boot-time footprint:
 // no per-frame new meshes, no noise evaluations outside the two corridors.
 const clip=(x)=>Math.max(0,Math.min(gridSize,x));
 const ix=(x)=>clip(Math.floor((x+half)/step));
 const x0=ix(Math.min(...anchors.map(a=>a.x))-REACH),x1=ix(Math.max(...anchors.map(a=>a.x))+REACH)+1;
 const z0=ix(Math.min(...anchors.map(a=>a.z))-REACH),z1=ix(Math.max(...anchors.map(a=>a.z))+REACH)+1;
 const localWidth=x1-x0,buf=new Float32Array(localWidth*(z1-z0));buf.fill(REACH*REACH);
 for(const a of anchors){
  const left=ix(a.x-REACH),right=ix(a.x+REACH),top=ix(a.z-REACH),bottom=ix(a.z+REACH);
  for(let z=top;z<=bottom;z++){
   const dz=z*step-half-a.z,dy=dz*dz,row=(z-z0)*localWidth-x0;
   for(let x=left;x<=right;x++){
    const dx=x*step-half-a.x,d=dx*dx+dy,k=row+x;
    if(d<buf[k])buf[k]=d;
   }
  }
 }
 for(let z=z0;z<z1;z++)for(let x=x0;x<x1;x++){
  const k=z*stride+x,origin=heights[k],distance=Math.sqrt(buf[(z-z0)*localWidth+(x-x0)]);
  if(distance<=160||distance>=REACH||!Number.isFinite(origin)||origin<17)continue;
  const wx=x*step-half,wz=z*step-half;
  const road=nearest(wx,wz,650);
  if(road?.d<=protectedDistance)continue;
  if(road&&protectedLand(wx,wz,samples[road.i],road.d))continue;
  if(!road&&protectedLand(wx,wz,null,Infinity))continue;
  const lateral=smooth(160,340,distance)*(1-smooth(865,1300,distance));
  const clear=road?smooth(protectedDistance,Math.max(protectedDistance+150,305),road.d):1;
  const altitude=smooth(75,330,origin); // stays visually quiet in the approach valley.
  const raw=alpineValleyReliefOffset(wx,wz,noise);
  const delta=raw*lateral*clear*altitude;
  if(!Number.isFinite(delta)||Math.abs(delta)<.11)continue;
  heights[k]+=delta;
  counts.touched++;
  if(delta>0){counts.raised++;counts.maxUp=Math.max(counts.maxUp,delta);}
  else {counts.lowered++;counts.maxDown=Math.max(counts.maxDown,-delta);}
  counts.minAnchorDistance=Math.min(counts.minAnchorDistance,distance);
  counts.maxAnchorDistance=Math.max(counts.maxAnchorDistance,distance);
 }
 if(!counts.touched)counts.minAnchorDistance=null;
 return counts;
}

