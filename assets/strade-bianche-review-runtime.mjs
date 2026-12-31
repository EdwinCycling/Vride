import {STRADE_2021} from './strade-bianche-2021.mjs';
import {createElevationProfileSampler,createWorldRouteRuntime} from './world-route-runtime.js';

const START='strade-2021-review-start';
const SURFACES=new Set(['limestone-gravel','asphalt','cobbles']);
// Siena stone is a provisional shared setts material until its local finish
// has been reviewed. The physical surface and distance remain independent.
const finishes={'limestone-gravel':'limestone-gravel',asphalt:'weathered-asphalt',cobbles:'paris-setts'};
const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));

// An isolated review graph. Coordinates are physical metres in the same frame
// as the LiDAR tiles. No connection to the public world graph is installed.
export function createStradeReviewRuntime(review,surfaceIntervals){
  const {stations,road,rideHeights,lengthM,lidarEvidence}=review??{};
  if(review?.id!==STRADE_2021.id||review.status!=='HOLD'||
    !Number.isFinite(lengthM)||lengthM<95000||lengthM>105000||
    !Array.isArray(stations)||stations.length<2||!Array.isArray(road)||road.length!==stations.length||
    !Array.isArray(rideHeights)||rideHeights.length!==stations.length||
    !stations.every((s,i)=>Number.isFinite(s)&&(!i||s>stations[i-1]))||
    Math.abs(stations[0])>1e-6||Math.abs(stations.at(-1)-lengthM)>.1||
    !road.every(p=>Array.isArray(p)&&p.length===3&&p.every(Number.isFinite))||
    !rideHeights.every(Number.isFinite)||!['routeSha256','profileSha256'].every(k=>/^[0-9a-f]{64}$/.test(lidarEvidence?.[k]??''))||
    typeof review.verticalDatum!=='string'||!review.verticalDatum.trim())
    throw Error('Gecontroleerd LiDAR-proefprofiel vereist');

  if(!Array.isArray(surfaceIntervals)||!surfaceIntervals.length||surfaceIntervals.some((s,i)=>
    !s||!SURFACES.has(s.kind)||![s.from,s.to].every(Number.isFinite)||s.to<=s.from||
    (s.widthM!==undefined&&(!Number.isFinite(s.widthM)||s.widthM<2.5||s.widthM>12))||
    Math.abs(s.from-(i?surfaceIntervals[i-1].to:0))>1e-6)||
    Math.abs(surfaceIntervals.at(-1).to-lengthM)>1e-6)
    throw Error('Aansluitende gecontroleerde wegdeksecties vereist');
  const intervals=surfaceIntervals.map(s=>({...s}));
  for(let i=1;i<road.length;i++){
    const horizontal=Math.hypot(road[i][0]-road[i-1][0],road[i][2]-road[i-1][2]);
    const span=stations[i]-stations[i-1];
    if(horizontal<=0||Math.abs(horizontal-span)>Math.max(.05,span*.005))
      throw Error('Rijafstand wijkt af van de geprojecteerde bronlijn');
  }
  const length=stations.at(-1),profile=stations.map((s,i)=>[s,rideHeights[i]]);
  const heightAt=createElevationProfileSampler(profile);
  function poseAt(distance){
    const d=clamp(distance,0,length);let lo=1,hi=stations.length-1;
    while(lo<hi){const mid=(lo+hi)>>1;if(stations[mid]<d)lo=mid+1;else hi=mid;}
    const a=road[lo-1],b=road[lo],t=(d-stations[lo-1])/(stations[lo]-stations[lo-1]);
    return {x:a[0]+(b[0]-a[0])*t,y:heightAt(d),z:a[2]+(b[2]-a[2])*t};
  }
  const gradeAt=d=>{const a=clamp(d-2,0,length),b=clamp(d+2,0,length);
    return b>a?100*(heightAt(b)-heightAt(a))/(b-a):0;};
  const surfaceAt=d=>intervals.find(s=>d<s.to)?.kind??intervals.at(-1).kind;
  const nodeIds=[START,...intervals.map((_,i)=>`strade-2021-review-node-${i}`)];
  const nodes=[0,...intervals.map(s=>s.to)].map((d,i)=>{
    const p=poseAt(d);return {id:nodeIds[i],x:p.x,y:p.z,elevationMeters:p.y};
  });
  const segments=intervals.map((s,i)=>{
    const a=poseAt(s.from),b=poseAt(s.to),inside=[];
    for(let j=1;j<stations.length-1;j++)if(stations[j]>s.from&&stations[j]<s.to)inside.push(j);
    const mapPoints=[[a.x,a.z],...inside.map(j=>[road[j][0],road[j][2]]),[b.x,b.z]];
    const elevationProfile=[[0,a.y],...inside.map(j=>[stations[j]-s.from,rideHeights[j]]),[s.to-s.from,b.y]];
    return {id:`${STRADE_2021.id}:surface:${i}`,name:STRADE_2021.name,kind:'gpx-route',
      from:nodeIds[i],to:nodeIds[i+1],lengthMeters:s.to-s.from,mapPoints,elevationProfile,
      roadFinish:finishes[s.kind],surfaceKind:s.kind,nativePoseAt:d=>poseAt(s.from+d),
      ...(s.widthM!==undefined?{roadWidthMeters:s.widthM}:{}),
      nativeGradeAt:d=>gradeAt(s.from+d),canonicalElevationAt:d=>heightAt(s.from+d),
      nativeRouteSection:true,allowedDirections:{forward:true,reverse:false}};
  });
  const graph={nodes,segments,junctions:[]};
  const runtime=createWorldRouteRuntime({graph,startNodeId:START,finite:true,raceMode:true,
    itinerary:segments.map(s=>({edgeId:s.id,fromNodeId:s.from}))});
  return {status:'HOLD',graph,
    sampleAt(d){const p=runtime.sampleAt(d);return {...p,surfaceKind:surfaceAt(clamp(d,0,length))};},
    sampleSurfaceAt(d){const p=runtime.sampleSurfaceAt(d);return {...p,surfaceKind:surfaceAt(clamp(d,0,length))};},
    advance:runtime.advance,getState:runtime.getState};
}
