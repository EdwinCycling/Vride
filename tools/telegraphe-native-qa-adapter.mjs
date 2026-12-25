// Local-only diagnostic adapter. Not imported by ride.html, not copied by Netlify.
// Real measured source axis and terrain are independent; visual smoothing never feeds trainer grade.
import {buildBoundedSourceRibbon} from '../assets/bounded-source-ribbon.mjs';
import {createRibbonRideSurface} from '../assets/ride-surface.js';
const ROAD_SHA='dc21e7c60c998af6360d5ff61a014788caccb08f840fc9a0e823bebb6827894b';
const MEASURED_SHA='2286ec423d197751bb3a5e04b9310d3af686c2e4ca38dddd068708f1b9e9ca96';
const TERRAIN_SHA='52bd4d72a753aa055981af24803194f4f7eced7503c1bbdf449f06f907d0ba71';
const require=(ok,message)=>{if(!ok)throw new Error(message)};
const clamp=(v,l,h)=>Math.max(l,Math.min(h,v));
const lerp=(a,b,t)=>a+(b-a)*t;
const bytes=v=>v instanceof Uint8Array?v:v instanceof ArrayBuffer?new Uint8Array(v):null;
async function verify(raw,digest,label){const b=bytes(raw);require(b,`${label} bytes required`);const hash=Array.from(new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256',b)),v=>v.toString(16).padStart(2,'0')).join('');require(hash===digest,`${label} source fingerprint mismatch`);return b;}
function localQa(context){
 let u;try{u=new URL(context?.origin)}catch{return false;}
 return ['http:','https:'].includes(u.protocol)&&['127.0.0.1','localhost','[::1]'].includes(u.hostname)&&context.origin===u.origin&&context.simulatedOnly===true&&context.persistence===false;
}
function rawRowAt(stations,s){
 if(s<=stations[0])return 0;if(s>=stations.at(-1))return stations.length-1;
 let lo=0,hi=stations.length-1;while(hi-lo>1){const m=(lo+hi)>>1;if(stations[m]>s)hi=m;else lo=m;}
 return lo+(s-stations[lo])/(stations[hi]-stations[lo]);
}
function interpPoint(points,r){const i=Math.min(points.length-1,Math.floor(r)),j=Math.min(points.length-1,i+1),t=r-i;return points[i].map((p,k)=>lerp(p,points[j][k],t));}
const freezeRows=rows=>Object.freeze(rows.map(row=>Object.freeze(row.slice())));
export async function createTelegrapheNorthQaAdapter({roadBytes,measuredBytes,terrainBytes,context,direction='forward'}={}){
 require(localQa(context),'Local loopback simulated-only QA context with persistence disabled required');
 require(['forward','reverse'].includes(direction),'Unsupported QA direction');
 const road=JSON.parse(new TextDecoder().decode(await verify(roadBytes,ROAD_SHA,'Road'))),measured=JSON.parse(new TextDecoder().decode(await verify(measuredBytes,MEASURED_SHA,'Measured overlay')));
 require(road.status==='source-candidate-not-startable'&&!road.publicCatalogue&&!road.trainerEligible,'Road hold gate changed');
 require(measured.status==='HOLD-local-visual-overlay-qualified'&&measured.localVisualOverlayEligible&&!measured.measuredContactSurfaceEligible&&!measured.trainerEligible&&!measured.joinGate.passed,'Measured overlay hold gate changed');
 const v=road.vertices,stations=Object.freeze(v.map(p=>p[0])),lengthM=stations.at(-1),origin=Object.freeze([v[0][1],v[0][2]]),sourceRoad=freezeRows(v.map(([,e,n,z])=>[e-origin[0],z,origin[1]-n]));
 const ribbon=buildBoundedSourceRibbon(sourceRoad,{loop:false,maxLateralM:.6,maxVerticalM:.25,maxStepM:3});const renderRoad=freezeRows(ribbon.points);
 const sourceStationAt=distance=>direction==='reverse'?lengthM-clamp(Number(distance)||0,0,lengthM):clamp(Number(distance)||0,0,lengthM);
 const rideDistanceAt=s=>direction==='reverse'?lengthM-s:s;
 const sourceAt=s=>interpPoint(sourceRoad,rawRowAt(stations,s));
 const renderRowAtStation=distance=>ribbon.renderRowAt(rawRowAt(stations,sourceStationAt(distance)));
 const bridgeGates=Object.freeze(road.diagnostics.bridgeGates.map(b=>Object.freeze({id:b.id,fromM:b.fromM,toM:b.toM,clearanceVerified:false,status:'HOLD'})));
 const overlay=measured.samples.map(p=>{const [x,,z]=sourceAt(p.stationM);return Object.freeze({sourceStationM:p.stationM,rideDistanceM:rideDistanceAt(p.stationM),originalSourceZM:p.sourceRoadZM,observedPosition:Object.freeze([x,p.observedSurfaceZM,z]),deltaM:p.observedSurfaceZM-p.sourceRoadZM,sourceClass:p.selectedClass,pointCount:p.selected.count,p10p90SpreadM:p.selected.p10p90SpreadM,contactEligible:false});});
 const measuredOverlay=Object.freeze(direction==='reverse'?overlay.reverse():overlay);
 let terrainData=null;
 const [xmin,ymin,xmax,ymax]=road.terrain.boundsEPSG2154,[tw,th]=road.terrain.gridWidthHeight,pixel=road.terrain.requestedResolutionMeters;
 if(terrainBytes!==undefined){const b=await verify(terrainBytes,TERRAIN_SHA,'IGN terrain');require(b.byteLength===tw*th*4,'Invalid source terrain byte size');const dv=new DataView(b.buffer,b.byteOffset,b.byteLength);terrainData=new Float32Array(tw*th);for(let i=0;i<terrainData.length;i++){const f=dv.getFloat32(i*4,true);require(Number.isFinite(f)&&f>500&&f<3000,'Invalid source terrain pixel');terrainData[i]=f;}}
 function terrainAt(x,z){
  if(!terrainData||!Number.isFinite(x)||!Number.isFinite(z))return null;
  const cx=(x+origin[0]-xmin)/pixel-.5,cy=(ymax-(origin[1]-z))/pixel-.5,ix=Math.floor(cx),iy=Math.floor(cy),rx=cx-ix,ry=cy-iy;
  if(ix<0||ix>=tw-1||iy<0||iy>=th-1)return null;
  return lerp(lerp(terrainData[iy*tw+ix],terrainData[iy*tw+ix+1],rx),lerp(terrainData[(iy+1)*tw+ix],terrainData[(iy+1)*tw+ix+1],rx),ry);
 }
 function sampleAt(distance){const d=clamp(Number(distance)||0,0,lengthM),s=sourceStationAt(d),row=rawRowAt(stations,s),rr=ribbon.renderRowAt(row),sourcePosition=sourceAt(s),visualPosition=interpPoint(renderRoad,rr);
  const before=sourceStationAt(Math.max(0,d-50)),after=sourceStationAt(Math.min(lengthM,d+50)),span=Math.abs(after-before),grade=span>0?100*(sourceAt(after)[1]-sourceAt(before)[1])/span:0;
  const lo=sourceStationAt(Math.max(0,d-1)),hi=sourceStationAt(Math.min(lengthM,d+1)),p=interpPoint(renderRoad,ribbon.renderRowAt(rawRowAt(stations,lo))),q=interpPoint(renderRoad,ribbon.renderRowAt(rawRowAt(stations,hi))),t=q.map((x,i)=>x-p[i]),norm=Math.hypot(...t)||1;
  const ground=terrainAt(sourcePosition[0],sourcePosition[2]),bridge=bridgeGates.find(b=>s>=b.fromM&&s<=b.toM);
  return {rideDistanceM:d,sourceStationM:s,sourceRow:row,renderRow:rr,sourcePosition,sourceElevationM:sourcePosition[1],visualPosition,visualTangent:t.map(x=>x/norm),sourceGradeDiagnosticPercent:grade,trainerGradePercent:null,sourceWidthM:5.5,terrainGroundM:ground,sourceRoadMinusGroundM:ground===null?null:sourcePosition[1]-ground,bridgeGateId:bridge?.id??null,explicitTerrainHold:Math.abs(s-5594.323229478725)<=15,contactCertified:false};
 }
 function createTerrainGeometry(THREE){require(terrainData,'Pinned source terrain required; no synthetic terrain fallback');const pos=new Float32Array(tw*th*3),indices=new Uint32Array((tw-1)*(th-1)*6);let t=0;for(let iy=0;iy<th;iy++)for(let ix=0;ix<tw;ix++){const k=iy*tw+ix;pos[k*3]=xmin+(ix+.5)*pixel-origin[0];pos[k*3+1]=terrainData[k];pos[k*3+2]=origin[1]-(ymax-(iy+.5)*pixel);if(ix<tw-1&&iy<th-1){indices[t++]=k;indices[t++]=k+tw;indices[t++]=k+1;indices[t++]=k+1;indices[t++]=k+tw;indices[t++]=k+tw+1;}}const mesh=new THREE.BufferGeometry();mesh.setAttribute('position',new THREE.BufferAttribute(pos,3));mesh.setIndex(new THREE.BufferAttribute(indices,1));mesh.computeVertexNormals();return mesh;}
 return Object.freeze({id:'telegraphe-north-ign-local-visual-qa',status:'HOLD-local-visual-qa-only',direction,lengthM,origin,sourceRoad,stations,renderRoad,renderDiagnostics:Object.freeze({maxLateralM:ribbon.maxObservedLateralM,maxVerticalM:ribbon.maxObservedVerticalM}),bridgeGates,measuredOverlay,sourceStationAt,rideDistanceAt,renderRowAtStation,sampleAt,sampleMeasuredAt:distance=>measuredOverlay.find(p=>Math.abs(p.rideDistanceM-distance)<1e-8)??null,terrainAt,terrainAvailable:terrainData!==null,terrainGrid:Object.freeze({width:tw,height:th,spacingM:pixel,bounds:[xmin,ymin,xmax,ymax]}),createTerrainGeometry,advance:(distance,requested)=>{const a=clamp(Number(distance)||0,0,lengthM),b=clamp(a+Math.max(0,Number(requested)||0),0,lengthM);return {positionM:b,advanceM:b-a,finished:b===lengthM};},canPersist:false,canExport:false,actualTrainerAllowed:false,trainerEligible:false,publicCatalogue:false,contactCertified:false,measuredContactSurfaceEligible:false});
}
// Diagnostic flat cross-section uses the declared 5.5m source width, not invented banking.
// Common ribbon triangle surface can be sampled for visual comparison only; unsupported terrain stays visible.
export function buildQaSourceRoadGeometry(THREE,adapter){
 require(adapter?.status==='HOLD-local-visual-qa-only'&&adapter.contactCertified===false,'QA adapter required');
 const pts=adapter.renderRoad,N=pts.length,half=2.75,rows=pts.map((p,i)=>{const a=pts[Math.max(0,i-1)],b=pts[Math.min(N-1,i+1)],dx=b[0]-a[0],dz=b[2]-a[2],len=Math.hypot(dx,dz)||1,rx=-dz/len,rz=dx/len;return {a:[p[0]-rx*half,p[1],p[2]-rz*half],b:[p[0]+rx*half,p[1],p[2]+rz*half],aLane:-half,bLane:half};});
 const pos=new Float32Array(N*6),idx=new Uint32Array((N-1)*6);for(let i=0;i<N;i++){pos.set(rows[i].a,i*6);pos.set(rows[i].b,i*6+3);if(i<N-1){idx.set([2*i,2*i+1,2*i+2,2*i+1,2*i+3,2*i+2],i*6);}}
 const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.BufferAttribute(pos,3));geometry.setIndex(new THREE.BufferAttribute(idx,1));geometry.computeVertexNormals();
 const surface=createRibbonRideSurface([{from:0,to:1,steps:N-1}],ratio=>rows[Math.round(ratio*(N-1))],{widthAt:()=>half});
 return {geometry,contactCertified:false,sampleRoad:(distance,lane=0)=>{const p=surface.sample(adapter.renderRowAtStation(distance)/(N-1),adapter.direction==='reverse'?-lane:lane,0,{});if(p&&adapter.direction==='reverse'){p.tx=-p.tx;p.tz=-p.tz;p.lane=-p.lane;}return p;}};
}
