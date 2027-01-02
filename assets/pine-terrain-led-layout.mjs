// Private terrain-led design candidate. Do not mount in the public graph until
// native F/R road/terrain/landmark proof, catalogue and service-worker review.
import {smoothRoutePolyline} from './world-route-geometry.js?v=37';
import {createElevationProfileSampler} from './world-route-runtime.js?v=45';

export const PINE_TERRAIN_LED_REVISION='pine-terrain-led-geometry-20261230-h';
const SWEEPS=[
 [[3545,345],[3360,320],[3020,335],[2600,340],[2390,255],[2420,160],[2610,122],[3050,132],[3520,135],[3625,65],[3580,-20],[3350,-35],[2910,-50],[2620,-65],[2570,-145],[2640,-225],[3050,-235],[3550,-215],[3800,-190],[3945,-95],[4000,15]],
 [[3980,215],[3900,300],[3810,330],[3790,390],[3850,445],[3960,480],[4070,460],[4130,425],[4150,403]],
 [[4240,390],[4240,250],[4215,40],[4210,-145],[4250,-230],[4310,-215],[4335,-125],[4320,90],[4340,280],[4390,355],[4450,310],[4460,150]],
 [[4455,-135],[4500,-185],[4570,-160],[4610,-55],[4700,55],[4730,150],[4660,260],[4620,345],[4670,455],[4770,505],[4830,435]],
 [[4820,220],[4817,70]],
 [[4790,-175],[4710,-210],[4590,-245],[4200,-345],[3900,-345],[3600,-365],[3250,-355],[2800,-345],[2480,-330],[2260,-230],[2090,-70],[2050,130],[2170,350],[2400,460],[2730,505],[3000,485],[3200,460],[3400,420]]
];
const d=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const smooth=(a,b,x)=>{const u=Math.max(0,Math.min(1,(x-a)/(b-a)));return u*u*(3-2*u);};
function pathStations(points){const cum=[0];for(let i=1;i<points.length;i++)cum.push(cum.at(-1)+d(points[i-1],points[i]));return cum;}
function poseAtArc(points,cum,s){
  s=Math.max(0,Math.min(cum.at(-1),s));let lo=0,hi=cum.length-1;
  while(hi-lo>1){let i=(lo+hi)>>1;if(cum[i]<s)lo=i;else hi=i;}
  const a=points[lo],b=points[hi],t=(s-cum[lo])/Math.max(1e-8,cum[hi]-cum[lo]);
  return [a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
}
function sourceFrame(segment,station,cum){
  const s=station/segment.lengthMeters*cum.at(-1),p=poseAtArc(segment.mapPoints,cum,s);
  const a=poseAtArc(segment.mapPoints,cum,s-1),b=poseAtArc(segment.mapPoints,cum,s+1);
  const n=d(a,b)||1;return {p,tx:(b[0]-a[0])/n,tz:(b[1]-a[1])/n};
}
const trapezoid=(s,L,r)=>s<=r?s*s/(2*r):s>=L-r?L-r-(L-s)*(L-s)/(2*r):s-r/2;
function extrema(sourceProfile,oldY,from,to){
 const key=[[from,oldY(from)],...sourceProfile.filter(p=>p[0]>from&&p[0]<to),[to,oldY(to)]],out=[key[0]];
 for(let i=1;i<key.length-1;i++)if((key[i][1]-key[i-1][1])*(key[i+1][1]-key[i][1])<0)out.push(key[i]);
 return [...out,key.at(-1)];
}
export function remapPineTerrainLedProfile(sourceProfile,oldY,blocks){
 const profile=[],meta=[];let s0=0;
 const add=(m,y)=>{const p=profile.at(-1);if(p&&Math.abs(p[0]-m)<1e-6)p[1]=y;else profile.push([m,y]);};
 for(let k=0;k<blocks.length;k++){
  const {m0,m1,physical:len}=blocks[k],oldLen=m1-m0;
  const startY=oldY(m0),endY=oldY(m1),ext=extrema(sourceProfile,oldY,m0,m1);
  const data={oldStart:m0,oldEnd:m1,newStart:s0,newEnd:s0+len,physical:len,startY,endY,extrema:ext};
  if(k===1||k===3){
   // Compact B/D corridors keep the original climb/valley extrema and total
   // vertical challenge; physical metres determine the grade, not old labels.
   let variation=0;for(let i=1;i<ext.length;i++)variation+=Math.abs(ext[i][1]-ext[i-1][1]);
   const ramp=14,n=ext.length-1,cruise=variation/(len-n*ramp);
   if(!Number.isFinite(cruise)||cruise>.22)throw Error('Pine terrain-led grade feasibility failed');
   let s=s0;
   for(let i=1;i<ext.length;i++){
    const ya=ext[i-1][1],yb=ext[i][1],dy=yb-ya,L=Math.abs(dy)/cruise+ramp,r=Math.min(ramp,L/2);
    const at=[0,r,L-r,L];for(let q=5;q<L;q+=5)at.push(q);
    for(const q of [...new Set(at)].sort((a,b)=>a-b))add(s+q,ya+dy*trapezoid(q,L,r)/(L-r));
    s+=L;
   }
   data.cruise=cruise;
  }else{
   // Pin the original tail grade close to the roundabout and blend to the
   // honest physical length. The source endpoint profile is unchanged.
   const scale=oldLen/len,at=[0,len];
   for(const [m] of sourceProfile)if(m>m0&&m<m1)at.push((m-m0)/scale);
   if(k===0)for(let q=5;q<=120;q+=5)at.push(q);
   if(k===blocks.length-1)for(let q=5;q<=120;q+=5)at.push(len-q);
   for(const q of [...new Set(at)].filter(q=>q>=0&&q<=len).sort((a,b)=>a-b)){
    let m=m0+q*scale;
    if(k===0)m+=(1-scale)*q*(1-smooth(30,120,q));
    if(k===blocks.length-1){const remaining=len-q;m-=(1-scale)*remaining*(1-smooth(30,120,remaining));}
    add(s0+q,oldY(m));
   }
  }
  s0+=len;meta.push(data);
 }
 return {profile,meta,lengthMeters:s0};
}
export function createPineTerrainLedSegment(segment){
 if(segment?.id!=='pine-hollow-mtb'||!segment.pineTrailheadSource)throw Error('Pine terrain-led design requires the trimmed native roundabout source');
 const scenery=structuredClone(segment.scenery),originalLength=segment.lengthMeters,oldY=segment.canonicalElevationAt??createElevationProfileSampler(segment.elevationProfile);
 if(scenery?.footbridges?.length!==2||!scenery.pond||!scenery.ravine)throw Error('Pine source scenery inventory changed');
 const anchors=[0,scenery.footbridges[0].at*originalLength,scenery.ravine.from*originalLength,scenery.pond.at*originalLength,scenery.ravine.to*originalLength,scenery.footbridges[1].at*originalLength,originalLength];
 if(anchors.some((v,i)=>i&&v<=anchors[i-1]))throw Error('Pine source landmark order changed');
 const originalCum=pathStations(segment.mapPoints);
 const frames=anchors.map((m,i)=>{
  const f=sourceFrame(segment,m,originalCum),shift=i===3?80:i===4||i===5?150:0;
  return {...f,m,originalPoint:f.p.slice(),p:[f.p[0]+shift,f.p[1]],shift,y:oldY(m)};
 });
 let mapPoints=[],blocks=[];
 for(let i=0;i<frames.length-1;i++){
  const a=frames[i],b=frames[i+1],controls=[a.p,[a.p[0]+24*a.tx,a.p[1]+24*a.tz],...SWEEPS[i],[b.p[0]-24*b.tx,b.p[1]-24*b.tz],b.p];
  const points=smoothRoutePolyline(controls,{maxPointSpacingMeters:1.75,closed:false});
  const physical=pathStations(points).at(-1);blocks.push({m0:a.m,m1:b.m,physical,controls});
  mapPoints.push(...points.slice(0,i===frames.length-2?undefined:-1));
 }
 const remap=remapPineTerrainLedProfile(segment.elevationProfile,oldY,blocks),lengthMeters=pathStations(mapPoints).at(-1);
 if(Math.abs(lengthMeters-remap.lengthMeters)>1e-5)throw Error('Pine terrain-led path/station mismatch');
 const at=[0,...remap.meta.map(b=>b.newEnd)],sampler=createElevationProfileSampler(remap.profile);
 scenery.footbridges[0].at=at[1]/lengthMeters;scenery.ravine.from=at[2]/lengthMeters;scenery.pond.at=at[3]/lengthMeters;scenery.ravine.to=at[4]/lengthMeters;scenery.footbridges[1].at=at[5]/lengthMeters;
 const result={...segment,mapPoints,lengthMeters,elevationProfile:remap.profile,profileBaseMeters:remap.profile[0][1],
  canonicalElevationAt:sampler,surfaceElevation:r=>sampler(r*lengthMeters),scenery,geometryNativeExact:true,
  pineTerrainLed:{revision:PINE_TERRAIN_LED_REVISION,sourceLength:originalLength,anchors:frames.map((f,i)=>({...f,newStation:at[i]})),blocks:remap.meta}};
 // A previously populated pose cache or station sample table must never
 // describe the old curve. The standard runtime projects this exact path.
 delete result.nativePoseAt;delete result.nativeStationSamples;delete result.nativeGradeAt;delete result.sharedRoad;
 return result;
}