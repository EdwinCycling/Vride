import {BAY_PIENZA_REVIEW} from './bay-pienza-reroute.mjs';
const bayDetourRange=[BAY_PIENZA_REVIEW.fromStation-120,BAY_PIENZA_REVIEW.toStation+BAY_PIENZA_REVIEW.deltaMeters+120];
const baySuffixRange=[19288+BAY_PIENZA_REVIEW.deltaMeters,19408+BAY_PIENZA_REVIEW.deltaMeters];
const bayReviewRanges=[bayDetourRange,baySuffixRange],bayLegacyRanges=[[19288,19408]];
// Exposed mountain roads need earth or a retaining wall under the pavement.
// The continent-scale grid is too coarse to raise a high hairpin without
// burying its lower neighbour. These local solids use the actual road line and
// reach the base ground, independent of graphics quality and trainer elevation.
import {trailEdgeWidths} from './ride-surface.js?v=31';
const ALPINE_IDS = new Set(['stelvio-ai-climb', 'stelvio-ridge-continuation', 'stelvio-valley-return']);
// Authored Tuscan roads and gateways need ordinary screened supports, not Alpine walls.
const TUSCAN_IDS = new Set(['pienza-route','pienza-close','border-finish-to-pienza-low','border-start-to-pienza-low']);
// Confirmed exposed shelves: original Borderlands pavement and the three short virtual Flanders gateway approaches.
const REPORTED_GAPS = new Map([
 ['tuesday-border-route', [906, 994]],
 // Both dry gate approaches are native-verified; leave the rural middle untouched.
 ['leuven-to-tuesday-flanders', [[0,120],[4424,4544]]],
 ['tuesday-flanders-access', [0,120]],
 ['tuesday-flanders-to-border', [0,120]],
 // Both the dry Bay and Pienza ends of this virtual link are verified.
 // Virtual crossing: earth approaches outside the certified viaduct, which
 // ride.html excludes from this support builder, and the dry lower road.
 ['bay-to-pienza-high', [[0,120],[1830,2270],...bayLegacyRanges]],
 // Three dry middle checkpoints near the existing settlement approaches are native-verified.
 ['coast-to-track', [[0,120],[2020,2250],[5020,5110],[7500,7600],[9084,9204]]],
 ['alpine-junction-to-stelvio-gate', [0,120]],
 ['east-bay-to-pine-trailhead', [2380,2500]],
 // Both Pine and Hill dry gate approaches, without filling the connecting valley.
 ['pine-trailhead-to-hill', [[0,120],[4680,4800]]],
 ['hill-to-bay', [0,120]],
 ['stelvio-gate-to-hill', [2680,2800]],
 // Existing source-backed Greenfell Hill gate and summit pavement sits above dry ground,
 // including the transition from grounded fictional approaches. Preserve its geometry.
 ['greenfell-climb', [[0,120],[6740,6800]]],
 ['greenfell-descent', [[0,60],[6874,6994]]],
 ['pine-hollow-mtb', [[0,120],[14880,15000]]],
 // Native road-contact checks: both dry coastal gateway approaches, no mid-route terrain fill.
 ['coast-west', [[0,120],[3080,3200]]],
 // Existing 145m fictional Leuven closure: dry land contact only; geometry held.
 ['leuven-city-close', [0,145]],
 // Only physical owner at Leuven gate, plus the distinct pre-replay approach.
 // The certified logical replay gets support from its existing physical ribbon.
 ['leuven-city-route', [[0,165],[15220,15282],[15386,15409]]]
]);
// The virtual north Valley-Leck road already has normal supports along its
// length; lower the gap threshold only on the two native-verified dry approaches.
// The reviewed authored north approach length is 7003.215784m. Keep the
// same last 120m endpoint support interval after the +23.884738m geometry change.
const REPORTED_LOW_GAPS = new Map([['valley-north-leck-link', [[0,120],[6883.21,7003.22]]]]);

// Expand only an already verified dry approach to a successfully built bridge.
// A planned or rejected crossing is not permission to fill its exposed valley.
function acceptedBridge(v) {
  return typeof v?.segmentId==='string' && Number.isFinite(v.from) && Number.isFinite(v.to) && v.to>v.from &&
    Number.isFinite(v.headroom) && v.headroom>=4.2 && Number.isFinite(v.maxUnsupportedSpan) &&
    v.maxUnsupportedSpan>0 && v.maxUnsupportedSpan<=60 && v.deck?.length>0 && v.piers?.length>0;
}
function bridgeApproachRanges(accepted,bayPienzaReview) {
  const matches=(certificationId,segmentId,from,to)=>accepted.some(v=>
    v.certificationId===certificationId && v.segmentId===segmentId && v.from>=from && v.from<=from+5 && v.to<=to && v.to>=to-5);
  const ranges=new Map();
  if(matches('coast-leuven-1','coast-to-track',8080,8340)&&matches('coast-leuven-2','coast-to-track',8590,8780)){
    ranges.set('coast-to-track',[[0,120],[2020,2250],[5020,5110],[7500,7600],[7950,9040],[9084,9204]]);
    ranges.set('leuven-city-route',[[0,165],[10650,10930],[11140,11530],[15220,15282],[15386,15409]]);
  }
  if(matches('bay-east-coast','bay-to-pienza-high',120,950)){
    ranges.set('bay-to-pienza-high',[[0,2270],...(bayPienzaReview?bayReviewRanges:bayLegacyRanges)]);
    ranges.set('coast-east',[500,1230]);
  }
  return ranges;
}

// A transitioning replay may still physically own a clipped part of its road.
// This is limited to the two verified Leuven seam ranges; no fully deduplicated
// station can regain earth support of its own. Actual asphalt clipping is untouched.
export function leuvenPartialPavementOwnsSupport(segment,station){
 const L=segment?.lengthMeters,shared=segment?.sharedRoad;
 if(segment?.id!== 'leuven-city-route'||L!==15409||shared?.ranges?.length!==1)return false;
 if(!((station>=15248&&station<=15282)||(station>=15386&&station<=15409)))return false;
 const ratio=station/L;
 return shared.ribbonScale(ratio)>.01&&Math.abs(shared.pavementOwnerAt(ratio).ratio-ratio)<1e-8;
}
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const horizontal=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const projected=(a,b,c)=>(b.x-a.x)*(c.z-a.z)-(b.z-a.z)*(c.x-a.x);
function pointLineDistance(p,a,b) {
  const x=b.x-a.x,z=b.z-a.z,t=clamp(((p.x-a.x)*x+(p.z-a.z)*z)/(x*x+z*z||1),0,1);
  return Math.hypot(p.x-a.x-t*x,p.z-a.z-t*z);
}
function crosses(a,b,c,d) {
 if(Math.max(a.x,b.x)<Math.min(c.x,d.x)||Math.max(c.x,d.x)<Math.min(a.x,b.x)
   ||Math.max(a.z,b.z)<Math.min(c.z,d.z)||Math.max(c.z,d.z)<Math.min(a.z,b.z))return false;
 return projected(a,b,c)*projected(a,b,d)<=0 && projected(c,d,a)*projected(c,d,b)<=0;
}
function distLine(a,b,c,d) {
 return crosses(a,b,c,d)?0:Math.min(pointLineDistance(a,c,d),pointLineDistance(b,c,d),pointLineDistance(c,a,b),pointLineDistance(d,a,b));
}
function inside(p,triangle) {
 const d=triangle.map((a,i)=>projected(a,triangle[(i+1)%3],p));
 return (d.every(x=>x>=0)||d.every(x=>x<=0)) && Math.abs(projected(...triangle))>1e-8;
}
const roadHalfWidth=p=>p.kind==='trail'?1.3:p.kind==='track'?4.5:3.5;
const obstaclePadding=.65;
function clearFootprint(index, anchors, shape, {allLevels=false}={}) {
 const reach=6, top=Math.max(...anchors.map(a=>a.y)), minStation=Math.min(...anchors.map(a=>a.segmentProgressMeters)), maxStation=Math.max(...anchors.map(a=>a.segmentProgressMeters));
 const xs=shape.map(p=>p.x), zs=shape.map(p=>p.z);
 const minX=Math.min(...xs),minZ=Math.min(...zs),maxX=Math.max(...xs),maxZ=Math.max(...zs);
 for (const i of index.queryRect(minX-reach,minZ-reach,maxX+reach,maxZ+reach)) {
  const a=index.points[i], b=index.points[i+1];
  if(a.kind==='sand'||(!allLevels&&Math.min(a.y,b.y)>top-2.5))continue;
  if(a.segmentId===anchors[0].segmentId && a.segmentProgressMeters>=minStation-14 && a.segmentProgressMeters<=maxStation+14)continue;
  const clearance=roadHalfWidth(a)+obstaclePadding;
  // The bucket rectangle is deliberately permissive. A road chord outside the
  // face bounds by more than its full clearance cannot be inside the face or
  // within the forbidden distance of any edge. A tiny outward margin makes this
  // a strict no-op even at floating-point boundary values.
  const guard=clearance+1e-6;
  if(Math.max(a.x,b.x)<minX-guard||Math.min(a.x,b.x)>maxX+guard||Math.max(a.z,b.z)<minZ-guard||Math.min(a.z,b.z)>maxZ+guard)continue;
  if(shape.length===3&&(inside(a,shape)||inside(b,shape)))return false;
  for(let j=0;j<shape.length-1+(shape.length===3);j++)if(distLine(shape[j],shape[(j+1)%shape.length],a,b)<clearance)return false;
 }
 return true;
}
// Reuse the identical lower-road clearance test for a locally derived SIM
// shoulder fill; no new footprint policy or special exemption is introduced.
export const clearRoadEarthFootprint=(index,anchors,face,options)=>clearFootprint(index,anchors,face,options);
const offset=(p,d,y)=>({x:p.x-p.tz*d,y,z:p.z+p.tx*d});
// Test the whole projected face, including its interior, before placing new
// earth. A dry center alone does not establish that the toe avoids a creek.
function dryFace(face,landAt){
 const [a,b,c]=face;
 if(!landAt((a.x+b.x+c.x)/3,(a.z+b.z+c.z)/3))return false;
 for(let i=0;i<3;i++){
  const p=face[i],q=face[(i+1)%3],n=Math.max(1,Math.ceil(horizontal(p,q)/3));
  for(let j=0;j<=n;j++){
   const t=j/n;
   if(!landAt(p.x+(q.x-p.x)*t,p.z+(q.z-p.z)*t))return false;
  }
 }
 return true;
}
// Undulating shelves share pavement and terrain contact points with the old
// profile. Vary their phase along the road, not their footprint near hairpins.
export function alpineRetainingProfile(t,phase,strength){
  if(t<=0||t>=1||strength<=0)return t;
  const envelope=Math.sin(Math.PI*t);
  return t+Math.min(1,strength)*envelope*(.052*Math.sin(Math.PI*4*t+phase)+.014*Math.sin(Math.PI*2*t-phase*.65));
}
function sidesAt(p,groundHeight,index,pavementAtStation=null) {
 // The 9 m athletics track needs its own full-width skirt; ordinary road/Alpine geometry retains its existing 7 m envelope.
 return [-1,1].map(side=>{
   // The narrow MTB approach follows its own rough, asymmetric dirt edge instead of the road-width skirt.
   const halfWidth=pavementAtStation?pavementAtStation(p.segmentProgressMeters)+.10:p.kind==='trail'?trailEdgeWidths(p.segmentProgressMeters)[side>0?0:1]+.15:p.kind==='track'?4.65:3.65;
   const top=p.y+.015, edge=offset(p,side*halfWidth,top);
   const gap=top-groundHeight(edge.x,edge.z);
   // Broaden only the deep upper-Alpine faces. Keep the nose tucked into
   // the road edge and merge the toe back into the real terrain. Constraints
   // below still shrink the profile aggressively above another road.
   const w=ALPINE_IDS.has(p.segmentId)?clamp((gap-26)/28,0,1):0, deep=w*w*(3-2*w);
   const spread=.93+.08*Math.sin(p.x*.017+p.z*.013+side*.8)+.065*Math.sin(p.x*.041-p.z*.031);
   const standardReach=clamp(gap*1.35,0,29);
   let maxReach=standardReach*(1-deep)+clamp(gap*1.95*spread,23,68)*deep;
   // Authored trail and connector valleys need a wider, irregular slope when
   // the coarse terrain lies far below the road. Fade into that shape so the
   // shoulder has no sudden change at the shallow/deep threshold.
   if(p.automaticSupport&&p.deepDrySupport){
     const t=clamp((gap-12)/20,0,1),blend=t*t*(3-2*t);
     const wide=clamp(gap*1.9*spread,29,220);
     maxReach+=(wide-maxReach)*blend;
   }
   let reach=maxReach;
   if(gap>1 && maxReach>2){
     // Setbacks are selected before emitting any triangles. A second, exact
     // footprint test below guards the span between stations on tight bends.
     const clear = meters=>clearFootprint(index,[p],[edge,offset(p,side*(halfWidth+meters),top)]);
     if(!clear(reach)){
       let lo=0,hi=reach;
       for(let step=0;step<7;step++){
         const middle=(lo+hi)*.5;
         if(clear(middle))lo=middle;else hi=middle;
       }
       reach=Math.max(0,lo-.05);
     }
   }
   const toe=offset(p,side*(halfWidth+reach),top);
   toe.y=Math.min(top-.60,groundHeight(toe.x,toe.z)-.38);
   const stone=gap>2.3 && reach<(p.automaticSupport&&p.deepDrySupport?gap*.74:Math.min(gap*.74,28));
   const rings=[edge];
   for(const t of [.13,.29,.45,.62,.77,.89]) {
     const wall=ALPINE_IDS.has(p.segmentId)&&p.y>=800?clamp((gap-4)/13,0,1)*clamp((p.y-800)/60,0,1):0;
     const phase=p.x*.044-p.z*.031+Math.sin(p.z*.062)*.9+side*.8;
     const band=alpineRetainingProfile(t,phase,wall*(stone?1:.70));
     const f=stone?band:.45*band+.55*band*band*(3-2*band);
     const rock=.50+.24*Math.sin(p.x*.095+p.z*.047+t*5)+.19*Math.sin(p.z*.122-p.x*.06+t*7);
     const relief=stone?0:Math.min(1.05+3.65*deep,reach*.075)*Math.sin(t*Math.PI)*(rock-.4);
     rings.push(offset(p,side*(halfWidth+t*reach),top+(toe.y-top)*f+relief));
   }
   rings.push(toe);
   return {edge,rings,gap,stone};
 });
}

export function buildStelvioRoadSupports({samples,index,groundHeight,pavementVisible=()=>true,additionalIds=[],minGapOverrides={},subMeterContactIds=[],acceptedCrossings=[],bayPienzaReview=false,dryLandAt=null,pavementAtStation=null}) {
 // The road index is immutable throughout this synchronous build; reuse exact
 // bucket candidates only here. Other road/contact queries retain normal behavior.
 index=index?.memoizedRectQueries?.()??index;
 const accepted=acceptedCrossings.filter(acceptedBridge),approachRanges=bridgeApproachRanges(accepted,bayPienzaReview);
 const earthAllowed=(p,q)=>pavementVisible(p,q)&&!accepted.some(v=>p.segmentId===v.segmentId&&p.segmentProgressMeters>=v.from&&q.segmentProgressMeters<=v.to);
 const result=[],extraIds=new Set(additionalIds),subMeterIds=new Set(subMeterContactIds);
 let points=[], activeId=null;
 const finish=()=>{
  if(points.length<2){points=[];return;}
  const baseMinGap=Math.max(subMeterIds.has(activeId)?.15:.4,Number(minGapOverrides[activeId])||.4),lowGapRanges=REPORTED_LOW_GAPS.get(activeId)??[];
  const plan=points.map(p=>sidesAt(p,groundHeight,index,pavementAtStation));
  for(let start=0; start<points.length-1;start+=100){
    const verts=[],uv=[],indices=[],stoneWeights=[],vertexIds=new Map();
    const midpointCache=new WeakMap();
    const midpoint=(a,b)=>{
      let row=midpointCache.get(a);if(!row){row=new WeakMap();midpointCache.set(a,row);}
      if(row.has(b))return row.get(b);
      const m={x:(a.x+b.x)/2,y:(a.y+b.y)/2,z:(a.z+b.z)/2};
      row.set(b,m);
      let reverse=midpointCache.get(b);if(!reverse){reverse=new WeakMap();midpointCache.set(b,reverse);}
      reverse.set(a,m);return m;
    };
    let omitted=0, supported=0;
    const end=Math.min(start+100,points.length-1);
    const add=(a,b,c,stone)=>{
      // Top-facing winding gives smooth terrain normals. Tight retaining surfaces
      // have a near-vertical slope, but are still material-matched to the mountain.
      if(projected(a,b,c)>0)[b,c]=[c,b];
      for(const p of [a,b,c]){
        let index=vertexIds.get(p);
        if(index===undefined){index=verts.length/3;vertexIds.set(p,index);verts.push(p.x,p.y,p.z);uv.push(p.x/4,p.z/4);stoneWeights.push(stone?1:0);}
        else if(stone)stoneWeights[index]=1;
        indices.push(index);
      }
    };
    for(let i=start;i<end;i++){
      const p=points[i],q=points[i+1], anchors=[p,q], pairs=[plan[i],plan[i+1]];
      if(horizontal(p,q)<1e-5 || !earthAllowed(p,q))continue;
      const minGap=lowGapRanges.some(([from,to])=>p.segmentProgressMeters>=from&&q.segmentProgressMeters<=to)?.15:baseMinGap;
      const automatic=p.automaticSupport||q.automaticSupport;
      const faceAllowed=face=>clearFootprint(index,anchors,face)&&(!automatic||dryFace(face,dryLandAt));
      const emitFace=(a,b,c,stone,depth=0)=>{
        if(faceAllowed([a,b,c])){add(a,b,c,stone);return true;}
        if(!automatic||depth>=5)return false;
        // Clip a long slope locally around roads and water. Dropping its whole
        // triangle leaves a visible gap many metres wide at a narrow crossing.
        const edges=[[a,b,c],[b,c,a],[c,a,b]].sort((u,v)=>horizontal(v[0],v[1])-horizontal(u[0],u[1]));
        const [u,v,w]=edges[0];if(horizontal(u,v)<3.5)return false;
        const m=midpoint(u,v),left=emitFace(u,m,w,stone,depth+1),right=emitFace(m,v,w,stone,depth+1);
        return left||right;
      };
      let any=false;
      for(let k=0;k<2;k++){
        const a=pairs[0][k],b=pairs[1][k];
        if(Math.max(a.gap,b.gap)<minGap)continue;
        const stone=a.stone||b.stone;
        const faces=[];
        for(let band=1;band<a.rings.length;band++){
          faces.push([a.rings[band-1],b.rings[band-1],a.rings[band]],[b.rings[band-1],b.rings[band],a.rings[band]]);
        }
        // On this edge the top and the rock face share vertices. When a real
        // projected crossing exists, there must NOT be a land-filled face on the lower asphalt.
        for(const face of faces){
          if(emitFace(...face,stone))any=true;
        }
      }
      if(any){
        supported++;
        // Cover the crown beneath the (separate) pavement to avoid seeing sky through the
        // top shoulder and carry the deck's full width where there is solid ground/walls.
        const [l,r]=pairs[0],[nl,nr]=pairs[1];
        for(const face of [[l.edge,r.edge,nl.edge],[r.edge,nr.edge,nl.edge]]) {
          emitFace(...face,false);
        }
      } else if(pairs.flat().some(p=>p.gap>=minGap)) omitted++;
    }
    if(verts.length){
      const Index=verts.length/3>65535?Uint32Array:Uint16Array;
      result.push({segmentId:activeId,from:points[start].segmentProgressMeters,to:points[end].segmentProgressMeters,positions:new Float32Array(verts),stoneWeights:new Uint8Array(stoneWeights),uv:new Float32Array(uv),indices:new Index(indices),omitted,supported});
    }
  }
  points=[];
 };
 for(const point of samples){
   if(activeId!==point.segmentId){finish();activeId=point.segmentId;}
   const gap=approachRanges.get(activeId)??(activeId===BAY_PIENZA_REVIEW.id&&bayPienzaReview?[[0,120],[1830,2270],...bayReviewRanges]:REPORTED_GAPS.get(activeId)),ranges=gap?(Array.isArray(gap[0])?gap:[gap]):[];
   const explicit=ALPINE_IDS.has(activeId)||TUSCAN_IDS.has(activeId)||extraIds.has(activeId)||ranges.some(([from,to])=>point.segmentProgressMeters>=from&&point.segmentProgressMeters<=to);
   // Fill bounded dry embankments only. Large drops need a designed crossing,
   // and deduplicated pavement and accepted viaducts remain protected below.
   let automatic=false,deepDrySupport=false;
   if(!explicit&&dryLandAt&&point.kind!=='sand'&&dryLandAt(point.x,point.z)){
    const gap=point.y+.015-groundHeight(point.x,point.z);
    const authoredDeep=['trail','connector','gpx-connector'].includes(point.kind);
    deepDrySupport=authoredDeep||gap>12;
    automatic=Number.isFinite(gap)&&gap>=.8&&gap<=(authoredDeep?160:40);
   }
   if(explicit||automatic)points.push(automatic?{...point,automaticSupport:true,deepDrySupport}:point);
   else if(points.length)finish(); // Do not span disjoint approach ranges with a synthetic support deck.
 }
 finish();
 return result;
}
