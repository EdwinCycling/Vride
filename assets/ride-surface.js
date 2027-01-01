// Rider placement in rendered world metres. Nothing here changes recorded grades,
// route distances, bike physics, or trainer commands.
import { createPolylineSampler, worldRoadStep } from './world-scenery.js?v=8';
import { splitRoadRange } from './world-road-streaming.js?v=1';
import { BICYCLE_REAR_AXLE_Z, BICYCLE_FRONT_AXLE_Z, BICYCLE_WHEELBASE, BICYCLE_TIRE_RADIUS } from './bicycle-dimensions.js?v=1';
export { BICYCLE_REAR_AXLE_Z, BICYCLE_FRONT_AXLE_Z, BICYCLE_TIRE_RADIUS, bicycleProbeStations } from './bicycle-dimensions.js?v=1';
import { pointOnStreetFan } from './world-junctions.js?v=19';
import { isHistoricHerriotRoad } from './world-road-materials.js?v=8';
import { flandersRoadWidth, flandersSurface, FLANDERS_CLIMBS, FLANDERS_EDGE } from './flanders-climbs.mjs';

const clamp = (v, min=0, max=1) => Math.min(max, Math.max(min, v));
const lerp = (a,b,t) => a+(b-a)*t;
const smooth = t => { const x=clamp(t); return x*x*(3-2*x); };
const EPS=1e-7;
export const WORLD_ROAD_LIFT = .12;
export const WOOD_DECK_LIFT = .24;
export const WOOD_APPROACH_METERS = 5.5;
export const woodApproachWeight = distance => 1-smooth(distance/WOOD_APPROACH_METERS);
const TIRE_SURFACE_GAP = .008;

export function triangleHeightAt(a,b,c,x,z) {
  const bx=b[0]-a[0], bz=b[2]-a[2], cx=c[0]-a[0], cz=c[2]-a[2];
  const px=x-a[0], pz=z-a[2], area=bx*cz-bz*cx;
  if (Math.abs(area)<1e-9) return undefined;
  const u=(px*cz-pz*cx)/area, v=(bx*pz-bz*px)/area;
  if (u < -EPS || v < -EPS || u+v > 1+EPS) return undefined;
  return a[1]+u*(b[1]-a[1])+v*(c[1]-a[1]);
}

// The same two triangles and the same diagonal used by strip()/buildGraphRoadRun().
export function createRibbonRideSurface(runs, rowAt, {clip, cacheRows=true, wraps=false, widthAt}={}) {
  const rowCache=new Map();
  const getRow=(run,index)=>{
    const ratio=run.from+(run.to-run.from)*index/run.steps;
    if (!cacheRows) return rowAt(ratio);
    if (!rowCache.has(ratio)) {
      if (rowCache.size>=4096) rowCache.delete(rowCache.keys().next().value);
      rowCache.set(ratio,rowAt(ratio));
    }
    return rowCache.get(ratio);
  };
  function indexAt(ratio) {
    let lo=0, hi=runs.length;
    while(lo<hi){const mid=(lo+hi)>>1;if(runs[mid].to<ratio-EPS)lo=mid+1;else hi=mid;}
    return lo;
  }
  function sample(ratio, lane, reserve, out={}){
    const run=runs[indexAt(ratio)];
    if (!run || ratio<run.from-EPS) return null;
    const step=clamp((ratio-run.from)/(run.to-run.from))*run.steps;
    const i=Math.min(run.steps-1,Math.floor(step)), t=step-i;
    const a=getRow(run,i), b=getRow(run,i+1);
    const aLane=lerp(a.aLane,b.aLane,t), bLane=lerp(a.bLane,b.bLane,t);
    const low=Math.min(aLane,bLane), high=Math.max(aLane,bLane);
    const limit=widthAt?.(ratio)??Infinity;
    const availableLow=Math.max(-limit,Math.min(0,low+reserve)), availableHigh=Math.min(limit,Math.max(0,high-reserve));
    lane=clamp(lane,availableLow,availableHigh);
    const v=clamp((lane-aLane)/(bLane-aLane || 1));
    const across=(axis)=> t+v<=1 ? a.a[axis]+(a.b[axis]-a.a[axis])*v+(b.a[axis]-a.a[axis])*t
      : b.b[axis]+(b.a[axis]-b.b[axis])*(1-v)+(a.b[axis]-b.b[axis])*(1-t);
    out.x=across(0); out.y=across(1); out.z=across(2);
    // Use the physical center-line tangent, not the changing width of a gravel edge.
    const ac=clamp(-a.aLane/(a.bLane-a.aLane||1)), bc=clamp(-b.aLane/(b.bLane-b.aLane||1));
    const dx=lerp(b.a[0],b.b[0],bc)-lerp(a.a[0],a.b[0],ac);
    const dz=lerp(b.a[2],b.b[2],bc)-lerp(a.a[2],a.b[2],ac), length=Math.hypot(dx,dz)||1;
        // Dense local Windy approach: the rendered cross-sections define a
    // continuous physical heading rather than the old constant-per-panel yaw.
    // Interpolate their normals while leaving lane contact on the actual triangles.
    const blend=run.headingBlendEnd?1-smooth((ratio-run.headingBlendStart)/(run.headingBlendEnd-run.headingBlendStart)):0;
    if(blend>0){
      const tangent=row=>{const x=row.a[2]-row.b[2],z=row.b[0]-row.a[0],n=Math.hypot(x,z)||1;return [x/n,z/n];};
      const u=tangent(a),w=tangent(b),tx=lerp(dx/length,lerp(u[0],w[0],t),blend),tz=lerp(dz/length,lerp(u[1],w[1],t),blend),n=Math.hypot(tx,tz)||1;
      out.tx=tx/n;out.tz=tz/n;
    }else{out.tx=dx/length;out.tz=dz/length;}
    out.lane=lane;
    out.laneAvailable=Math.min(lane-low,high-lane);
    return out;
  }
  // Only test sections close to the route station. A nearby hairpin or a
  // genuine bridge on the same road must not attract tyres across the gap.
  function heightAt(ratio,x,z,referenceY){
    let best=Infinity, height;
    function search(t){
      const middle=indexAt(t);
      for(let j=Math.max(0,middle-1);j<=Math.min(middle+1,runs.length-1);j++){
        const run=runs[j], step=(t-run.from)/(run.to-run.from)*run.steps;
        if(step < -4 || step>run.steps+4) continue;
        let a=getRow(run,Math.max(0,Math.floor(step)-3));
        for(let i=Math.max(1,Math.floor(step)-2);i<=Math.min(run.steps,Math.floor(step)+4);i++){
          const b=getRow(run,i);
          if(x>=Math.min(a.a[0],a.b[0],b.a[0],b.b[0])-EPS && x<=Math.max(a.a[0],a.b[0],b.a[0],b.b[0])+EPS
            &&z>=Math.min(a.a[2],a.b[2],b.a[2],b.b[2])-EPS && z<=Math.max(a.a[2],a.b[2],b.a[2],b.b[2])+EPS){
            for(const tri of [[a.a,a.b,b.a],[a.b,b.b,b.a]]){
              const polygons=clip?.(run.from+(run.to-run.from)*i/run.steps,tri)??[tri];
              for(const p of polygons) for(let k=1;k+1<p.length;k++){
                const y=triangleHeightAt(p[0],p[k],p[k+1],x,z), gap=Math.abs(y-referenceY);
                if(gap<best){best=gap;height=y;}
              }
            }
          }
          a=b;
        }
      }
    }
    search(ratio);
    if (wraps && ratio<.02) search(ratio+1);
    if (wraps && ratio>.98) search(ratio-1);
    return height;
  }
  return {sample,heightAt};
}

export function trailEdgeWidths(station) {
  const rough=phase=>Math.sin(station*.19+phase)*.18+Math.sin(station*.63+phase*1.7)*.10+Math.sin(station*1.61+phase*2.3)*.055;
  return [.8,2.9].map(phase=>clamp(.68+rough(phase),.42,1.15));
}

// Grade the first part of the virtual Pienza closure around the adjacent
// recorded pass instead of running a new steep ramp across it. This is a
// rendered elevation only; the true GPX and FTMS profiles remain unchanged.
export function connectPienzaRoadSurface(segments,heightAt){
  const link=segments.find(s=>s.id==='pienza-close'), original=segments.find(s=>s.id==='pienza-route');
  if(!link||!original || link.pienzaAuthoredLoop || link.from!==original.to || link.to!==original.from)return;
  const target=createPolylineSampler(link.mapPoints), ox=link.mapPoints[0][0],oz=link.mapPoints[0][1];
  const own=createPolylineSampler(original.mapPoints), neighbours=[];
  const start=heightAt(link.elevationProfile,0);
  for(let m=0;m<=original.lengthMeters;m+=2){
    const ratio=m/original.lengthMeters, profile=original.sharedRoad?.sample(ratio);
    const [x,z]=profile?[profile.x,profile.z]:own(ratio);
    if(Math.hypot(x-ox,z-oz)>140)continue;
    const y=profile?.y??heightAt(original.elevationProfile,m);
    if(Math.abs(y-start)<4.5)neighbours.push({x,z,y});
  }
  link.surfaceElevation=ratio=>{
    const m=ratio*link.lengthMeters, intended=heightAt(link.elevationProfile,m);
    if(m>=640 || m<=EPS)return intended;
    // Roll through the at-grade opening, then distribute the climb over the
    // rest of the virtual link rather than raising a wall beside the bend.
    let y=intended-(heightAt(link.elevationProfile,80)-start)*smooth(m/90)*(1-smooth((m-120)/520));
    if(m<150){
      const [x,z]=target(ratio);let ownY=y,best=13**2;
      for(const p of neighbours){const d=(x-p.x)**2+(z-p.z)**2;if(d<best){best=d;ownY=p.y;}}
      y=lerp(y,ownY,1-smooth((Math.sqrt(best)-6)/7));
    }
    return y;
  };
}

// A verified second Borderlands pass rejoins its declared closing link at
// the existing pavement, 2.4 m above its noisy recorded finish. Keep that
// physical pavement height into the synthetic link instead of dropping the
// rendered rider at the node; no changes to either recorded profile.
export function connectBorderlandsRoadSurface(segments,heightAt){
  const link=segments.find(s=>s.id==='tuesday-border-close'),track=segments.find(s=>s.id==='tuesday-border-route');
  if(!link||!track?.sharedRoad||link.from!==track.to)return;
  const shared=track.sharedRoad;
  const owner=shared.pavementOwnerAt(1-40/track.lengthMeters);
  if(owner.ratio>.82)return;
  const witnesses=Array.from({length:121},(_,i)=>shared.sample(clamp(owner.ratio+(i-60)/track.lengthMeters)));
  const closest=(x,z)=>witnesses.reduce((best,p)=>Math.hypot(p.x-x,p.z-z)<Math.hypot(best.x-x,best.z-z)?p:best);
  const [x,z]=track.mapPoints.at(-1),anchor=closest(x,z);
  const start=heightAt(link.elevationProfile,0), correction=anchor.y-start;
  if(Math.hypot(anchor.x-x,anchor.z-z)>3.2 || Math.abs(correction)>3.1)return;
  track.surfaceElevation=ratio=>{
    const m=(1-ratio)*track.lengthMeters,point=shared.sample(ratio);
    if(m>=24)return point.y;
    return lerp(closest(point.x,point.z).y,point.y,smooth((m-10)/14));
  };
  link.surfaceElevation=ratio=>heightAt(link.elevationProfile,ratio*link.lengthMeters)+correction*(1-smooth(ratio*link.lengthMeters/88));
  // The same verified existing pavement is also the physical departure for
  // the authored Toscana link (the Remco FlandersÃ¢â‚¬â€œPienza itinerary uses it).
  // Apply only to this incident fictional connector, never the recorded profile.
  const toPienza=segments.find(s=>s.id==='border-finish-to-pienza-low'&&s.kind==='gpx-connector'&&s.from===track.to);
  if(toPienza){
    const pienzaCorrection=anchor.y-heightAt(toPienza.elevationProfile,0);
    if(Math.abs(pienzaCorrection)<=3.1)
      toPienza.surfaceElevation=ratio=>heightAt(toPienza.elevationProfile,ratio*toPienza.lengthMeters)+pienzaCorrection*(1-smooth(ratio*toPienza.lengthMeters/88));
  }
}

export function createWorldRoadLayout(segment, heightAt, {junctionRanges=[],bridges=[]}={}){
  const points=segment.mapPoints;
  const mapLength=points.slice(1).reduce((length,p,i)=>length+Math.hypot(p[0]-points[i][0],p[1]-points[i][1]),0);
  const physicalTrail=segment.kind==='trail', track=segment.kind==='track', sand=segment.kind==='sand';
  const defaultWidth=physicalTrail?1.3:track?9:sand?6.2:7;
  const width=(segment.kind==='gpx-route'||segment.flandersNetwork) && Number.isFinite(segment.roadWidthMeters)
    ? Math.max(2.5,Math.min(12,segment.roadWidthMeters)) : defaultWidth;
  const closed=segment.from===segment.to, shared=segment.sharedRoad;
  const polyline=createPolylineSampler(points);
  const nativeAt=ratio=>segment.nativePoseAt?.(ratio*segment.lengthMeters);
  const xyAt=ratio=>{const p=nativeAt(ratio)??shared?.sample(ratio);return p?[p.x,p.z]:polyline(ratio);};
  function row(ratio){
    let [x,z]=xyAt(ratio);
    const tangentDelta=2/Math.max(4,mapLength);
    let before=ratio-tangentDelta, after=ratio+tangentDelta;
    if(closed){if(before<0)before+=1;if(after>1)after-=1;}
    const [px,pz]=xyAt(clamp(before)), [nx,nz]=xyAt(clamp(after));
    const dx=nx-px,dz=nz-pz,length=Math.hypot(dx,dz)||1;
    let rx=-dz/length,rz=dx/length;
    if(segment.hillRoundaboutPhysical||segment.pineRoundaboutPhysical){const p=nativeAt(ratio);if(p){rx=-p.tz;rz=p.tx;}}
    const sourceAnchor=segment.hillRoundaboutSource;
    if(sourceAnchor){const distance=(sourceAnchor.sourceFrom>0?ratio:1-ratio)*mapLength;if(distance<4){const w=1-smooth(distance/4),[tx,tz]=sourceAnchor.anchorTangent;rx=lerp(rx,-tz,w);rz=lerp(rz,tx,w);const n=Math.hypot(rx,rz)||1;rx/=n;rz/=n;}}
    const pineSource=segment.pineTrailheadSource;
    if(pineSource)for(const [side,tangent] of Object.entries(pineSource.anchors)){const d=(side==='start'?ratio:1-ratio)*mapLength;if(d<4){const w=1-smooth(d/4),[tx,tz]=tangent;rx=lerp(rx,-tz,w);rz=lerp(rz,tx,w);const n=Math.hypot(rx,rz)||1;rx/=n;rz/=n;}}
    const y=(segment.surfaceElevation?.(ratio)??nativeAt(ratio)?.y??shared?.sample(ratio).y??heightAt(segment.elevationProfile,ratio*segment.lengthMeters))+WORLD_ROAD_LIFT;
    const localWidth=flandersRoadWidth(segment,ratio*segment.lengthMeters,width);
    let aLane=localWidth/2,bLane=-localWidth/2;
    if(physicalTrail){
            // The terrain-led route uses honest new metres, but the two untouched
      // physical trailhead arms still own their original edge-width anchors.
      const sourceSpan=segment.pineTerrainLed&&pineSource?pineSource.sourceTo-pineSource.sourceFrom:segment.lengthMeters;
      const station=(pineSource?.sourceFrom??0)+ratio*sourceSpan;
      const [left,right]=trailEdgeWidths(station);
      // A looping trail uses the same edge shape on both sides of the lap seam.
      const nearEnd=closed?smooth((station-(segment.lengthMeters-7))/7):0;
      const [left0,right0]=nearEnd?trailEdgeWidths(0):[left,right];
      aLane=lerp(left,left0,nearEnd);bLane=-lerp(right,right0,nearEnd);
    }
    if(segment.pineTrailTaper){const t=segment.pineTrailTaper,p=Math.max(0,Math.min(1,(ratio*segment.lengthMeters-t.blendStart)/(t.blendEnd-t.blendStart))),w=smooth(p),[left,right]=trailEdgeWidths(t.sourceStation);aLane=lerp(3.5,t.sourceReverse?right:left,w);bLane=-lerp(3.5,t.sourceReverse?left:right,w);}
    const v=ratio*mapLength*.1;
    // The wooden deck is a straight span, even when the original trail
    // curves underneath. Meet the physical end beam squarely on both sides.
    for(const deck of decks){
      const offset=Math.max(deck.from-ratio,ratio-deck.to,0)*mapLength;
      if(offset>=woodApproachMeters)continue;
      const weight=woodApproachWeight(offset);
      const along=(ratio-deck.at)*mapLength;
      x=lerp(x,deck.x+deck.tx*along,weight);
      z=lerp(z,deck.z+deck.tz*along,weight);
      rx=lerp(rx,-deck.tz,weight);rz=lerp(rz,deck.tx,weight);
      const norm=Math.hypot(rx,rz)||1;
      rx/=norm;rz/=norm;
      const edge=deck.deckWidthMeters/2;
      aLane=lerp(aLane,Math.min(edge,width/2),weight);
      bLane=lerp(bLane,-Math.min(edge,width/2),weight);
    }
    const ax=x+rx*aLane,az=z+rz*aLane,bx=x+rx*bLane,bz=z+rz*bLane;
    const ya=segment.surfaceVertexElevation?.(ratio,ax,az,y)??y;
    const yb=segment.surfaceVertexElevation?.(ratio,bx,bz,y)??y;
    let edgeA=ya,edgeB=yb;
    for(const deck of decks){
      const offset=Math.max(deck.from-ratio,ratio-deck.to,0)*mapLength;
      if(offset>=woodApproachMeters)continue;
      const weight=woodApproachWeight(offset);
      edgeA=lerp(edgeA,deck.y,weight);edgeB=lerp(edgeB,deck.y,weight);
    }
    return {a:[Math.fround(ax),Math.fround(edgeA),Math.fround(az),0,v],b:[Math.fround(bx),Math.fround(edgeB),Math.fround(bz),1,v],aLane,bLane};
  }
  // Rendered/contact ramp only. Recorded grade and trainer settings are separate.
  const woodApproachMeters=WOOD_APPROACH_METERS;
  const decks=bridges.map(bridge=>({ ...bridge,
    deckWidthMeters:bridge.deckWidthMeters||2.55,approachMeters:woodApproachMeters,
    from:clamp(bridge.at-bridge.deckLengthMeters/(2*Math.max(1,mapLength))),
    to:clamp(bridge.at+bridge.deckLengthMeters/(2*Math.max(1,mapLength))),
    y:heightAt(segment.elevationProfile,bridge.at*segment.lengthMeters)+WOOD_DECK_LIFT
  })).sort((a,b)=>a.from-b.from);
  const ranges=[];
  let cursor=0;
  for(const deck of decks){if(deck.from>cursor)ranges.push({from:cursor,to:deck.from});cursor=Math.max(cursor,deck.to);}
  if(cursor<1)ranges.push({from:cursor,to:1});
  const paintJunctions=[...junctionRanges,...(shared?.junctionPaintRanges??[])];
  // Rural historical lanes use the existing unpainted half of the same
  // asphalt atlas. Do not change junction cuts, mesh rows or the modern access.
  const periodUnpainted=isHistoricHerriotRoad(segment)||!!segment.flandersNetwork;
    const paintCuts=[...paintJunctions.flat(),...decks.flatMap(d=>[clamp(d.from-woodApproachMeters/mapLength),clamp(d.to+woodApproachMeters/mapLength)])];
  // Only the measured first 60 physical metres of Windy Canyon. Its route
  // station, elevations, wind and boundary geometry remain exactly unchanged.
  const windyApproach=segment.id==='windy-canyon';
  if(windyApproach)paintCuts.push(60/mapLength);
  const roundaboutSource=segment.hillRoundaboutSource;if(roundaboutSource)paintCuts.push(roundaboutSource.sourceFrom>0?6/mapLength:1-6/mapLength);const pineSource=segment.pineTrailheadSource;if(pineSource){if(pineSource.anchors.start)paintCuts.push(6/mapLength);if(pineSource.anchors.end)paintCuts.push(1-6/mapLength);}
  if(segment.id===FLANDERS_EDGE||segment.sourceEdgeId===FLANDERS_EDGE){
    const from=segment.id===FLANDERS_EDGE?0:segment.sourceFrom;
    const to=segment.id===FLANDERS_EDGE?segment.lengthMeters:segment.sourceTo;
    if(Number.isFinite(from)&&to>from)for(const c of FLANDERS_CLIMBS)for(const d of [c.cobblesFrom,c.summitMeters]){
      const ratio=(d-from)/(to-from);if(ratio>0&&ratio<1)paintCuts.push(ratio);
    }
  }
  const chunks=[];
  if(!sand) for(const {from,to} of ranges) for(const chunk of splitRoadRange(xyAt,mapLength,from,to,850)){
    const runs=[];
    for(const range of shared?.pavementRanges(chunk.from,chunk.to)??[{from:chunk.from,to:chunk.to}]){
      const cuts=[range.from,range.to,...paintCuts.filter(v=>v>range.from&&v<range.to)].sort((a,b)=>a-b);
      for(let i=1;i<cuts.length;i++){
        const from=cuts[i-1],to=cuts[i],middle=(from+to)/2;
                const fineWindy=windyApproach&&middle*mapLength<60,roundabout=!!segment.hillRoundaboutPhysical||!!segment.pineRoundaboutPhysical||!!roundaboutSource&&(roundaboutSource.sourceFrom>0?middle:1-middle)*mapLength<6||!!pineSource&&(pineSource.anchors.start&&middle*mapLength<6||pineSource.anchors.end&&(1-middle)*mapLength<6);
        if(to-from>1e-8)runs.push({from,to,steps:Math.max(1,Math.ceil((to-from)*mapLength/(fineWindy||roundabout ? .25 : worldRoadStep(segment.kind)))),
          ...(roundabout?{headingBlendStart:1,headingBlendEnd:2}:fineWindy?{headingBlendStart:50/mapLength,headingBlendEnd:60/mapLength}:{}),
          unpainted:periodUnpainted||(flandersSurface(segment,middle*segment.lengthMeters)?.stone??0)>.5||paintJunctions.some(([a,b])=>middle>=a&&middle<=b)});
      }
    }
    if(runs.length)chunks.push({...chunk,runs});
  }
  return {segment,kind:segment.kind,width,mapLength,row,xyAt,chunks,decks,closed};
}

// A densely surveyed turn can have dozens of mesh rows between the
// bicycle centre and an axle. Only probe the current road, within one
// wheelbase. Missing triangles remain missing, never use nearby terrain.
export function tyreHeightOnRibbon(surface,ratio,station,ratioAt,x,z,y){
  const direct=surface.heightAt(ratio,x,z,y);
  if(Number.isFinite(direct))return direct;
  for(const distance of [.6,.3,.9,.15,.45,.75,1.05]){
    const back=surface.heightAt(ratioAt(station-distance),x,z,y);
    const front=surface.heightAt(ratioAt(station+distance),x,z,y);
    if(Number.isFinite(back)&&Number.isFinite(front))return Math.abs(back-y)<=Math.abs(front-y)?back:front;
    if(Number.isFinite(back))return back;
    if(Number.isFinite(front))return front;
  }
  return direct;
}

export function placeBicycleOnRoad(center,heightAt,scale=1,out={}) {
  const yaw=Math.atan2(center.tx,center.tz);
  const rear=-BICYCLE_REAR_AXLE_Z*scale, front=BICYCLE_FRONT_AXLE_Z*scale, span=BICYCLE_WHEELBASE*scale;
  function feet(cosPitch){
    const dx=center.tx*cosPitch,dz=center.tz*cosPitch;
    out.rearX=center.x-dx*rear;out.rearZ=center.z-dz*rear;out.frontX=center.x+dx*front;out.frontZ=center.z+dz*front;
    out.rearY=heightAt(out.rearX,out.rearZ,center.y);
    out.frontY=heightAt(out.frontX,out.frontZ,center.y);
    return Number.isFinite(out.rearY)&&Number.isFinite(out.frontY);
  }
  let cosPitch=1,pitch=0,grounded=feet(cosPitch);
  for(let i=0;grounded&&i<5;i++){
    pitch=Math.atan2(out.frontY-out.rearY,span*cosPitch);
    const projected=Math.cos(pitch);if(Math.abs(cosPitch-projected)*span<.0002)break;
    cosPitch=projected;grounded=feet(cosPitch);
  }
  if(grounded && Math.abs(out.frontY-out.rearY-span*Math.sin(pitch))>.045){
    // Bracket discontinuities in the triangulated surface, separately at the two real axle positions.
    let lo=-1.05,hi=1.05;
    for(let i=0;i<12;i++){
      pitch=(lo+hi)/2;
      if(!feet(Math.cos(pitch))){grounded=false;break;}
      if(out.frontY-out.rearY>span*Math.sin(pitch))lo=pitch;else hi=pitch;
    }
    if(Math.abs(out.frontY-out.rearY-span*Math.sin(pitch))>.08)grounded=false;
  }
  const radius=BICYCLE_TIRE_RADIUS*scale;
  // The bike is rotated below the hubs. Counteract the hub's resulting
  // rearward shift and vertical drop, keeping both tyre contacts on the line.
  const forward=grounded?radius*Math.sin(pitch):0;
  out.x=center.x+center.tx*forward;out.z=center.z+center.tz*forward;
  out.y=(grounded?lerp(out.rearY,out.frontY,rear/span)+radius*(1-Math.cos(pitch)):center.y)+TIRE_SURFACE_GAP;
  out.pitch=grounded?pitch:0;out.yaw=yaw;out.grounded=grounded;
  return out;
}

function nearbyHeight(a,b,referenceY){
  return b===undefined || (a!==undefined && Math.abs(a-referenceY)<=Math.abs(b-referenceY)) ? a : b;
}

// A junction apron fills the spaces between ribbons. Put its floor just
// below the connected road edges; a flat disk on top of a sloped road is a
// step that a rigid two-wheel bike cannot traverse with both tyres planted.
export function roadApronHeight(layouts,node,centerY,radius){
  let floor=centerY+WORLD_ROAD_LIFT;
  for(const layout of layouts.values()){
    const {segment,mapLength}=layout;
    if(layout.kind==='sand')continue;
    const sides=[...(segment.from===node.id?[1]:[]),...(segment.to===node.id?[-1]:[])];
    for(const direction of sides) for(let d=0;d<=radius+1;d+=.6){
      const ratio=clamp(d/Math.max(1,mapLength));
      floor=Math.min(floor,layout.row(direction>0?ratio:1-ratio).a[1]);
    }
  }
  return floor-.012;
}

// Two short, visibly sandy shore ramps tie the dune route into Coast Start.
// The return track crosses Windy Canyon around m9,982; the drawn sand must
// meet its asphalt there, not leave a tyre and half a rider below it.
export function createCoastSandApproach(layout,groundHeight,shoreHeight){
  const length=layout.segment.lengthMeters;
  const offsets=[-5.8,-4.8,-3.8,-2.8,-2,-1,0,1,2,2.8,3.8,4.8,5.8];
  const cols=offsets.length, triangles=new Map(), cell=3;
  const key=(x,z)=>`${x}:${z}`;
  const meshes=[[0,23],[length-46,length]].map(([from,to],part)=>{
    const rows=Math.ceil((to-from)*1.6)+1, verts=[], indices=[],uv=[],opacity=[];
    for(let i=0;i<rows;i++){
      const station=lerp(from,to,i/(rows-1)),ratio=station/length;
      const [x,z]=layout.xyAt(ratio), row=layout.row(ratio);
      const rx=(row.a[0]-row.b[0])/layout.width,rz=(row.a[2]-row.b[2])/layout.width;
      const onRamp=part?smooth((station-(length-46))/19):1-smooth((station-5)/18);
      for(const lane of offsets){
        const px=x+rx*lane,pz=z+rz*lane,ground=groundHeight(px,pz);
        const blend=onRamp*(1-smooth((Math.abs(lane)-2.5)/3.3));
        const y=ground+.018+Math.max(0,shoreHeight-ground-.018)*blend;
        verts.push([Math.fround(px),Math.fround(y),Math.fround(pz)]);
        uv.push(px*.45,pz*.45);opacity.push(Math.sqrt(blend));
      }
      if(i)for(let k=0;k<cols-1;k++){
        const a=(i-1)*cols+k,b=i*cols+k;
        indices.push(a,b,a+1,a+1,b,b+1);
      }
    }
    for(let i=0;i<indices.length;i+=3){
      const tri=indices.slice(i,i+3).map(index=>verts[index]);
      const x=tri.map(v=>v[0]),z=tri.map(v=>v[2]);
      for(let bx=Math.floor(Math.min(...x)/cell);bx<=Math.floor(Math.max(...x)/cell);bx++)
        for(let bz=Math.floor(Math.min(...z)/cell);bz<=Math.floor(Math.max(...z)/cell);bz++){
          const k=key(bx,bz);if(!triangles.has(k))triangles.set(k,[]);triangles.get(k).push(tri);
        }
    }
    return {positions:Float32Array.from(verts.flat()),indices:Uint16Array.from(indices),uv:Float32Array.from(uv),opacity:Float32Array.from(opacity)};
  });
  function heightAt(x,z){
    let y;
    for(const [a,b,c] of triangles.get(key(Math.floor(x/cell),Math.floor(z/cell)))??[]){
      const h=triangleHeightAt(a,b,c,x,z);
      if(h!==undefined)y=Math.max(h,y??-Infinity);
    }
    return y;
  }
  return {meshes,heightAt};
}

export function createWorldRideSurface(layouts,{clippers=new Map(),aprons=new Map(),groundHeight=()=>0,sandApproaches=new Map()}={}){
  const ribbons=new Map([...layouts].map(([id,layout])=>[id,createRibbonRideSurface(layout.chunks.flatMap(c=>c.runs),layout.row,{
    clip:clippers.get(id)?.clip,wraps:layout.closed,widthAt:layout.kind==='trail'?()=>.20:undefined
  })]));
  const deckContains=(d,x,z,margin=0)=>{
    const dx=x-d.x,dz=z-d.z;
    return Math.abs(dx*d.tx+dz*d.tz)<=d.deckLengthMeters/2+margin && Math.abs(-dx*d.tz+dz*d.tx)<=d.deckWidthMeters/2;
  };
  const apronHeight=(layout,ratio,x,z)=>{
    let y;
    if(layout.mapLength*Math.min(ratio,1-ratio)>18) return y;
    for(const node of [layout.segment.from,layout.segment.to]){
      const a=aprons.get(node);
      if(Number.isFinite(a?.y) && (a.patch?pointOnStreetFan(a,x,z):Math.hypot(x-a.x,z-a.z)<=a.radius*.996)) {const h=a.heightAt?.(x,z)??a.y;y=y===undefined?h:Math.max(y,h);}
    }
    return y;
  };
  const sandGround=(id,x,z)=>Math.max(groundHeight(x,z),sandApproaches.get(id)?.heightAt(x,z)??-Infinity);
  function windTurnHeight(turn,x,z,referenceY){
    // This one surveyed-profile/virtual-plan join has an ordinary low apron under
    // its rising at-grade strip. The higher actual triangle owns both tyre and
    // centre contact; the older nearest-apron rule would produce a 40cm step.
    // Fail closed to existing selection if the exact two local road refs change.
    const apronY=turn.stelvioGateOptical===true?aprons.get('stelvio-gate')?.y:undefined;
    const stelvioTop=turn.stelvioGateOptical===true&&turn.nodeId==='stelvio-gate'&&Number.isFinite(apronY)&&turn.refs.length===14&&turn.refs.some(r=>r.id==='alpine-junction-to-stelvio-gate')&&turn.refs.some(r=>r.id==='stelvio-ai-climb')&&turn.refs.every(r=>Number.isFinite(r.ratio)&&(r.id==='alpine-junction-to-stelvio-gate'&&r.ratio>=1-21/2346-1e-8&&r.ratio<=1||r.id==='stelvio-ai-climb'&&r.ratio<=21/13920+1e-8&&r.ratio>=0));
    // Exact at-grade Valley approach: use existing road/apron top, not lower apron.
    const valleyApron=aprons.get('valley-junction');
    const valleyTop=turn.valleyJunctionOptical===true&&turn.nodeId==='valley-junction'&&Number.isFinite(valleyApron?.y)&&Math.abs(valleyApron.y-95.1030894165039)<.001&&valleyApron.radius===5.5&&turn.refs.length===14&&new Set(turn.refs.map(r=>r.id)).size===2&&turn.refs.every(r=>Number.isFinite(r.ratio)&&r.ratio<=1&&((r.id==='greenfell-valley-link'&&r.ratio>=1-21/4592.175358328992-1e-8)||(r.id==='valley-b-to-link'&&r.ratio>=1-21/2548.8278141905494-1e-8)));
    if(turn.valleyJunctionOptical===true&&!valleyTop)return undefined;
    const top=stelvioTop||valleyTop;
    if(top)referenceY=(valleyTop?valleyApron.y:apronY)+10;
    let best;
    for(const ref of turn.refs){
      const layout=layouts.get(ref.id),ribbon=ribbons.get(ref.id),clipper=clippers.get(ref.id);
      if(!layout||!ribbon)continue;
      let y;
      if(turn.mixedSand&&layout.kind==='sand'){
        // Only the existing drawn ramp and the shared paved apron can own this
        // mixed transition. Do not invent a paved ribbon on open dune terrain.
        const ramp=sandApproaches.get(ref.id)?.heightAt(x,z);
        if(Number.isFinite(ramp))y=Math.max(groundHeight(x,z),ramp);
      }else y=ribbon.heightAt(ref.ratio,x,z,referenceY);
      if(clipper)y=nearbyHeight(y,clipper.surfaceHeight(x,z,referenceY),referenceY);
      const apron=apronHeight(layout,ref.ratio,x,z);
      if(apron!==undefined)y=Math.max(y??-Infinity,apron);
      best=(top||turn.mixedSand)&&Number.isFinite(y)?Math.max(best??-Infinity,y):nearbyHeight(best,y,referenceY);
    }
    return best;
  }
  function sample(ref,lane,out={}) {
    const layout=layouts.get(ref.id);
    if (!layout) return null;
    delete out.hillTurn;
    if(ref.windTurn){
      const t=ref.windTurn,offset=(Number(lane)||0)*t.laneFactor;
      const x=t.x-t.tz*offset,z=t.z+t.tx*offset,y=windTurnHeight(t,x,z,WORLD_ROAD_LIFT);
      if(Number.isFinite(y))return Object.assign(out,{x,y,z,tx:t.tx,tz:t.tz,lane:offset,laneAvailable:1,id:ref.id,ratio:ref.ratio,ownerRatio:ref.ratio,kind:layout.kind,junctionProbe:0,windTurn:t});
      // The physical strips, not the proposed curve, own contact.
      // An unexpectedly changed mesh falls back to the existing ride line.
    }
    delete out.windTurn;
    delete out.expeditionTurn;
    delete out.junctionTurn;
    const curvedJunction=ref.junctionTurn??ref.expeditionTurn;
    if(curvedJunction){
      const t=curvedJunction,offset=(Number(lane)||0)*t.laneFactor;
      let x=t.x-t.tz*offset,z=t.z+t.tx*offset,tx=t.tx,tz=t.tz;
      if((t.trackAlpineOptical||t.leuvenFlandersOptical||t.greenfellSummitOptical||t.pineHillGateOptical||t.stelvioGateOptical||t.valleyJunctionOptical)&&t.edgeBlend<1){
        const source=sample({...ref,expeditionTurn:undefined},lane,{}),f=t.edgeBlend;
        if(source){x=lerp(source.x,x,f);z=lerp(source.z,z,f);tx=lerp(source.tx,tx,f);tz=lerp(source.tz,tz,f);const n=Math.hypot(tx,tz);if(n>1e-8){tx/=n;tz/=n;}}
      }
      const referenceY=aprons.get(t.nodeId)?.y;
      const y=Number.isFinite(referenceY)?windTurnHeight(t,x,z,referenceY):undefined;
      if(Number.isFinite(y)){if(t.greenfellSummitOptical||t.pineHillGateOptical||t.stelvioGateOptical||t.valleyJunctionOptical||t.swiftBridgeOptical)Object.assign(out,{scenicArea:layout.segment.scenicArea,segmentProgressMeters:ref.ratio*layout.segment.lengthMeters,segmentLengthMeters:layout.segment.lengthMeters,canonicalDirection:ref.direction});return Object.assign(out,{x,y,z,tx,tz,lane:offset,laneAvailable:1,id:ref.id,ratio:ref.ratio,ownerRatio:ref.ratio,kind:layout.kind,junctionProbe:0,...(ref.junctionTurn?{junctionTurn:t}:{expeditionTurn:t})});}
    }
    if(ref.hillTurn){
      const t=ref.hillTurn,offset=(Number(lane)||0)*t.laneFactor;
      const x=t.x-t.tz*offset,z=t.z+t.tx*offset,referenceY=aprons.get('hill-gate')?.y;
      const y=Number.isFinite(referenceY)?windTurnHeight(t,x,z,referenceY):undefined;
      if(Number.isFinite(y))return Object.assign(out,{x,y,z,tx:t.tx,tz:t.tz,lane:offset,laneAvailable:1,id:ref.id,ratio:ref.ratio,ownerRatio:ref.ratio,kind:layout.kind,junctionProbe:0,hillTurn:t});
      // Existing paved contact wins; never fabricate the fan if a mesh is absent.
    }
    const {ratio,direction}=ref, ribbon=ribbons.get(ref.id), clipper=clippers.get(ref.id);
    const deck=layout.decks.find(d=>ratio>=d.from&&ratio<=d.to);
    const owner=layout.segment.sharedRoad?.pavementOwnerAt(ratio);
    const opticalRatio=owner?.ratio??ratio, opticalDirection=direction*(owner?.direction??1);
    const scale=ref.keepLapLane||(!aprons.has(layout.segment.from)&&!aprons.has(layout.segment.to)) ? 1
      : smooth(Math.min(ratio,1-ratio)*layout.mapLength/7);
    let laneInTravel=(Number(lane)||0)*(ref.laneFactor??1)*scale;
    for(const span of layout.decks){
      const gap=Math.max(span.from-ratio,ratio-span.to,0)*layout.mapLength;
      if(gap<span.approachMeters){
        laneInTravel=lerp(clamp(laneInTravel,-.20,.20),laneInTravel,smooth(gap/span.approachMeters));
      }
    }
    let sampled;
    if(layout.kind==='sand'){
      const [x,z]=layout.xyAt(ratio), row=layout.row(ratio);
      const nx=(row.a[0]-row.b[0])/layout.width,nz=(row.a[2]-row.b[2])/layout.width;
      const across=clamp(laneInTravel,-1.75,1.75)*opticalDirection;
      out.x=x+nx*across;out.z=z+nz*across;out.y=sandGround(ref.id,out.x,out.z);
      out.tx=nz;out.tz=-nx;out.lane=across;out.laneAvailable=layout.width/2-Math.abs(across);
    }else if(deck){
      const along=lerp(-deck.deckLengthMeters/2,deck.deckLengthMeters/2,clamp((ratio-deck.from)/(deck.to-deck.from)));
      const across=clamp(laneInTravel,-.20,.20)*opticalDirection;
      out.x=deck.x+deck.tx*along-deck.tz*across;out.z=deck.z+deck.tz*along+deck.tx*across;out.y=deck.y;
      out.tx=deck.tx;out.tz=deck.tz;out.lane=across;out.laneAvailable=deck.deckWidthMeters/2-Math.abs(across);
    }else{
      sampled=ribbon.sample(opticalRatio,laneInTravel*opticalDirection,.30,out);
      if(!sampled) return null;
      if(clipper && (clipper.isSeam(ratio)||clipper.isSeam(opticalRatio))){
        const local=ribbon.heightAt(opticalRatio,out.x,out.z,out.y);
        const seam=clipper.surfaceHeight(out.x,out.z,out.y);
        out.y=nearbyHeight(local,seam,out.y)??out.y;
      }
    }
    const apron=apronHeight(layout,ratio,out.x,out.z);
    if(apron!==undefined)out.y=Math.max(out.y,apron);
    out.id=ref.id;out.ratio=ratio;out.ownerRatio=opticalRatio;out.kind=deck?'deck':layout.kind;
    out.scenicArea=layout.segment.scenicArea;out.segmentProgressMeters=ratio*layout.segment.lengthMeters;
    out.segmentLengthMeters=layout.segment.lengthMeters;
    out.canonicalDirection=direction;
    const roundaboutSource=layout.segment.hillRoundaboutSource;
    const pineSource=layout.segment.pineTrailheadSource;const nearRoundabout=layout.segment.hillRoundaboutPhysical||layout.segment.pineRoundaboutPhysical||roundaboutSource&&(roundaboutSource.sourceFrom>0?ratio<2.2/layout.mapLength:1-ratio<2.2/layout.mapLength)||pineSource&&(pineSource.anchors.start&&ratio*layout.mapLength<2.2||pineSource.anchors.end&&(1-ratio)*layout.mapLength<2.2);
    // Dense physical roundabout rows search a metre around the tyre station.
    // A legacy 2.8m adjacent probe skips the actual graded merge contact.
    out.junctionProbe=layout.mapLength*Math.min(ratio,1-ratio)<2.2?(nearRoundabout?.8:2.8*layout.segment.lengthMeters/Math.max(1,layout.mapLength)):0;
    out.tx*=opticalDirection;out.tz*=opticalDirection;out.lane*=opticalDirection;
    return out;
  }
  function heightAt(center,x,z,referenceY){
    if(center.expeditionTurn)return windTurnHeight(center.expeditionTurn,x,z,referenceY);
    if(center.windTurn)return windTurnHeight(center.windTurn,x,z,referenceY);
    if(center.hillTurn)return windTurnHeight(center.hillTurn,x,z,referenceY);
    const layout=layouts.get(center.id), clipper=clippers.get(center.id);
    if(!layout)return undefined;
    if(layout.kind==='sand')return Math.max(sandGround(center.id,x,z),apronHeight(layout,center.ratio,x,z)??-Infinity);
    for(const deck of layout.decks) if(Math.abs(deck.at-center.ratio)*layout.mapLength<deck.deckLengthMeters/2+2 && deckContains(deck,x,z,.025)) return deck.y;
    const ribbon=ribbons.get(center.id);
    let height=ribbon.heightAt(center.ownerRatio,x,z,referenceY);
    if(clipper && (clipper.isSeam(center.ratio)||clipper.isSeam(center.ownerRatio))) height=nearbyHeight(height,clipper.surfaceHeight(x,z,referenceY),referenceY);
    const apron=apronHeight(layout,center.ratio,x,z);
    return apron===undefined?height:Math.max(height??-Infinity,apron);
  }
  const alternateContact={};
  function fitBicycle(ref,lane,scale,out,nearbyRefs=()=>[]){
    const center={};
    let around;
    const requests=[...new Set([lane,lane*.5,0,.24,-.24,.48,-.48,.72,-.72])];
    const tryFit=(ref,request)=>{
      if(!sample(ref,request,center))return false;
      const result=placeBicycleOnRoad(center,(x,z,y)=>{
        const local=heightAt(center,x,z,y);
        if(!center.junctionProbe)return local;
        let adjacent=local;
        around??=nearbyRefs(center.junctionProbe);
        for(const candidate of around){
          if(candidate.id===ref.id || !sample(candidate,request,alternateContact))continue;
          const plausible=heightAt(alternateContact,x,z,y);
          if(Math.abs(plausible-y)<1.5)adjacent=nearbyHeight(adjacent,plausible,y);
        }
        return adjacent;
      },scale,out);
      if(result.grounded)out.laneUsed=request;
      return result.grounded;
    };
    for(const requested of requests)if(tryFit(ref,requested))return true;
    // A real bicycle can roll half a wheel length around the top of a very
    // sharp weld. Keep that correction on the same road, never on a nearby
    // crossing. This last resort is only used when neither normal axle spans.
    const layout=layouts.get(ref.id);
    for(const meters of [.22,-.22,.44,-.44]){
      if(!layout)break;
      const ratio=ref.ratio+meters*ref.direction/Math.max(1,layout.mapLength);
      if(ratio<0||ratio>1)continue;
      for(const requested of [lane,0,.24,-.24])if(tryFit({...ref,ratio},requested))return true;
    }
    return false;
  }
  // New senders use canonical station; accept older senders' reversed station
  // as well, but never project wildly mismatching coordinates to another road.
  function remoteReference(rider){
    const layout=layouts.get(rider.road);
    if(!layout||!(rider.length>0))return null;
    const fraction=clamp(rider.position/rider.length), c={};
    let best=null, minimum=36;
    for(const ratio of [fraction,1-fraction]){
      const ref={id:rider.road,ratio,direction:1};
      if(!sample(ref,0,c)) continue;
      const mismatch=(rider.x-c.x)**2+(rider.z-c.z)**2+.25*(rider.y-c.y)**2;
      if(mismatch<minimum){
        ref.direction=c.tx*Math.sin(rider.heading)+c.tz*Math.cos(rider.heading)<0?-1:1;
        minimum=mismatch;best=ref;
      }
    }
    return best;
  }
  return {sample,heightAt,fitBicycle,remoteReference,isSingleTrack:ref=>layouts.get(ref.id)?.kind==='trail'};
}
