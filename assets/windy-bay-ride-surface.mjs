// Private authored arc contact adapter. Only exact mounted source triangles
// may answer height, never an assumed planar apron or unrelated ground.
import {placeBicycleOnRoad} from './ride-surface.js?v=34';
import {windyBayArc,WINDY_BAY_REVISION} from './windy-bay-authored-owner.mjs?v=1';
const ARC='windy-bay-hairpin',WIND='windy-canyon',HILL='hill-to-bay';
export function createWindyBayTriangleContact(triangles){if(!Array.isArray(triangles)||!triangles.length)throw Error('Missing actual Windy Bay road union');const cells=new Map();for(const t of triangles){if(t.length!==3||t.some(v=>v.length!==3||v.some(x=>!Number.isFinite(x))))throw Error('Invalid Windy Bay road triangle');const [a,b,c]=t,d=(b[0]-a[0])*(c[2]-a[2])-(b[2]-a[2])*(c[0]-a[0]);if(Math.abs(d)<1e-14)continue;const q={a,b,c,d};for(let x=Math.floor(Math.min(...t.map(v=>v[0])));x<=Math.floor(Math.max(...t.map(v=>v[0])));x++)for(let z=Math.floor(Math.min(...t.map(v=>v[2])));z<=Math.floor(Math.max(...t.map(v=>v[2])));z++){const k=`${x},${z}`;if(!cells.has(k))cells.set(k,[]);cells.get(k).push(q);}}
 return(x,z)=>{let y;for(const {a,b,c,d} of cells.get(`${Math.floor(x)},${Math.floor(z)}`)??[]){const u=((x-a[0])*(c[2]-a[2])-(z-a[2])*(c[0]-a[0]))/d,v=((b[0]-a[0])*(z-a[2])-(b[2]-a[2])*(x-a[0]))/d;if(u< -1e-8||v< -1e-8||u+v>1+1e-8)continue;const h=a[1]+u*(b[1]-a[1])+v*(c[1]-a[1]);y=y===undefined?h:Math.max(y,h);}return y;};}
const nearSource=ref=>ref.windyBaySourceSlice&&Number.isFinite(ref.windyBaySourceLength)&&Math.abs(ref.ratio*ref.windyBaySourceLength-ref.windyBaySourceEnd)<=2.5;
/** Only active on the revised itinerary's marked references. Unrelated road
 * references call the original surface unchanged, even if they cross Bay. */
export function createWindyBayRideSurface({base,transaction,sourceAnchors=null,qa=false}){
 if(qa!==true||transaction?.revision!==WINDY_BAY_REVISION||transaction?.physicalRoad?.contextVerified!==true||typeof transaction.isLive!=='function'||!transaction.isLive())throw Error('Unproved mounted Windy Bay source union');
 const anchors=sourceAnchors??{wind:{length:10000,end:9986,ratio:.9986},hill:{length:3900,end:3884,ratio:3884/3900}};if(transaction.graphRevision==='hill-gate-roundabout-r1'&&Math.abs(anchors.hill.length-3783.1359361362893)>1e-7)throw Error('Wrong mounted Hill source anchor');const arc=windyBayArc(),contact=createWindyBayTriangleContact(transaction.physicalRoad.triangles),stats={samples:0,misses:0,fits:0,fitMisses:0,ownerLost:0};const marked=ref=>ref?.windyBayRevision===WINDY_BAY_REVISION;
 function sample(ref,lane,out={}){delete out.windyBayContact;if(!marked(ref))return base.sample(ref,lane,out);if(!transaction.isLive()){stats.ownerLost++;return null;}
  if(ref.id!==ARC){const q=base.sample(ref,lane,out);if(q&&nearSource(ref)){const y=contact(q.x,q.z);stats.samples++;if(!Number.isFinite(y)){stats.misses++;return null;}q.y=y;q.windyBayContact=true;}return q;}
  if(!Number.isFinite(ref.ratio)||ref.ratio<0||ref.ratio>1||![1,-1].includes(ref.direction))return null;const p=arc.sample(ref.ratio*arc.length),offset=Number(lane)||0;if(Math.abs(offset)>3)return null;const tx=p.tx*ref.direction,tz=p.tz*ref.direction,canonicalLane=offset*ref.direction,along=ref.ratio*arc.length;let dx=-p.tz*canonicalLane,dz=p.tx*canonicalLane;
  // The actual source ribbon's lane basis differs by a few millimetres from
  // its analytical centre tangent. Blend that exact measured lane offset at
  // each shared anchor; reverse uses the same canonical lateral position.
  const blend=(distance,id,ratio,direction,anchor)=>{if(distance>=1.5)return;const q=base.sample({id,ratio,direction},canonicalLane,{});if(!q)throw Error('Missing source anchor lane');const t=1-distance/1.5,w=t*t*(3-2*t);dx+=(q.x-anchor.x-dx)*w;dz+=(q.z-anchor.z-dz)*w;};blend(along,WIND,anchors.wind.ratio,1,arc.sample(0));blend(arc.length-along,HILL,anchors.hill.ratio,-1,arc.sample(arc.length));const x=p.x+dx,z=p.z+dz,y=contact(x,z);stats.samples++;if(!Number.isFinite(y)){stats.misses++;return null;}
  return Object.assign(out,{x,y,z,tx,tz,lane:offset,laneAvailable:3-Math.abs(offset),id:ARC,ratio:ref.ratio,ownerRatio:ref.ratio,kind:'connector',segmentProgressMeters:ref.ratio*arc.length,segmentLengthMeters:arc.length,canonicalDirection:ref.direction,junctionProbe:0,windyBayContact:true});}
 function heightAt(center,x,z,referenceY){if(!center.windyBayContact)return base.heightAt(center,x,z,referenceY);if(!transaction.isLive()){stats.ownerLost++;return undefined;}return contact(x,z);}
 // Pack riders retain their requested line up to the witnessed tyre-safe 2.8 m.
 // Taper only wider requests over the last 12 m of each source, so no visual jump
 // or disappearance occurs when the fixed-width race simulation meets this bend.
 function constrainRideLane(ref,lane){if(!marked(ref))return lane;const d=ref.id===ARC?0:Math.abs(ref.ratio*ref.windyBaySourceLength-ref.windyBaySourceEnd),t=Math.max(0,Math.min(1,d/12)),limit=2.8+.6*t*t*(3-2*t);return Math.max(-limit,Math.min(limit,Number(lane)||0));}
 function fitBicycle(ref,lane,scale,out,nearbyRefs=()=>[]){
  if(!marked(ref))return base.fitBicycle(ref,lane,scale,out,nearbyRefs);
  if(!transaction.isLive()){stats.ownerLost++;return false;}
  const requested=constrainRideLane(ref,lane);
  if(ref.id!==ARC&&!nearSource(ref))return base.fitBicycle(ref,requested,scale,out,nearbyRefs);
  const center=sample(ref,requested,{});if(!center){stats.fitMisses++;return false;}const q=placeBicycleOnRoad(center,(x,z,y)=>heightAt(center,x,z,y),scale,out);if(q.grounded){out.laneUsed=requested;stats.fits++;return true;}stats.fitMisses++;return false;
 }
 function remoteReference(rider){if(rider?.road!==ARC)return base.remoteReference(rider);if(!transaction.isLive()||!(rider.length>0))return null;const ratio=Math.max(0,Math.min(1,rider.position/rider.length));let best=null,error=36;for(const value of [ratio,1-ratio]){const r={id:ARC,ratio:value,direction:1,windyBayRevision:WINDY_BAY_REVISION},c=sample(r,0,{});if(!c)continue;const d=(rider.x-c.x)**2+(rider.z-c.z)**2+.25*(rider.y-c.y)**2;if(d<error){r.direction=c.tx*Math.sin(rider.heading)+c.tz*Math.cos(rider.heading)<0?-1:1;best=r;error=d;}}return best;}
 return {...base,sample,heightAt,fitBicycle,remoteReference,constrainRideLane,windyBayContact:contact,windyBayStats:stats};
}
