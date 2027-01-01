// Crown's authored raised bridge is returned as kind "connector", not "deck".
// Match the actual bridgeFurniture rail interval in scenic-loop-scenery.mjs
// (canonical 36m to length-36m); reserve 1m at end caps for the actor/arm.
// Only the named Crown bridge owner is affected, not its incident roads or other feed gameplay.
const CROWN_BRIDGE_OWNER='scenicloop-crown-water-bridge';
const CROWN_RAIL_START_M=36, FEED_ENDCAP_CLEARANCE_M=1;
function crownRailBlocksFeed(center){
  if(center.id!==CROWN_BRIDGE_OWNER)return false;
  const m=center.segmentProgressMeters,L=center.segmentLengthMeters;
  if(!Number.isFinite(m)||!Number.isFinite(L))return true;
  return m>=CROWN_RAIL_START_M-FEED_ENDCAP_CLEARANCE_M&&m<=L-CROWN_RAIL_START_M+FEED_ENDCAP_CLEARANCE_M;
}

// Physical neighboring ribbon guard: the world road index supplies the
// exact closest native station for each nearby edge; the existing surface
// owns its actual paved/deck/apron triangles. Do not infer a 3.5m width.
export function createFeedPavementGuard(surface,index,lengthById){
 if(!surface||!index?.queryRect||!index?.points||!lengthById?.get)return ()=>true;
 return (x,z,referenceY)=>{
  const nearby=new Map();
  for(const i of index.queryRect(x-12,z-12,x+12,z+12)){
   const a=index.points[i],b=index.points[i+1];if(!a||!b||a.segmentId!==b.segmentId)continue;
   const vx=b.x-a.x,vz=b.z-a.z,dx=x-a.x,dz=z-a.z,t=Math.max(0,Math.min(1,(dx*vx+dz*vz)/(vx*vx+vz*vz||1))),d=Math.hypot(dx-vx*t,dz-vz*t);
   if(d>12||d>=(nearby.get(a.segmentId)?.d??Infinity))continue;
   nearby.set(a.segmentId,{d,station:a.segmentProgressMeters+(b.segmentProgressMeters-a.segmentProgressMeters)*t});
  }
  for(const [id,p] of nearby){
   const length=lengthById.get(id);if(!(length>0)||!Number.isFinite(p.station)){if(p.d<5)return true;continue;}
   const center=surface.sample({id,ratio:Math.max(0,Math.min(1,p.station/length)),direction:1},0,{});
   if(!center){if(p.d<5)return true;continue;}
   if(center.kind==='sand'){if(p.d<Math.max(0,center.laneAvailable)+.10)return true;continue;}
   if(Number.isFinite(surface.heightAt(center,x,z,referenceY)))return true;
  }
  return false;
 };
}
// Exact mounted gravel triangle sampler. Geometry is static, local coordinates
// are world coordinates for World road batches. Grid avoids per-frame raycasts.
export function makeFeedVergeHeightSampler(geometry,{doubleSided=false,minUp=.85}={}){
 const p=geometry?.attributes?.position?.array,ids=geometry?.index?.array;
 if(!p||!ids)return ()=>null;
 const step=2,grid=new Map(),cell=(x,z)=>Math.floor(x/step)+':'+Math.floor(z/step);
 for(let i=0;i+2<ids.length;i+=3){
  const a=ids[i]*3,b=ids[i+1]*3,c=ids[i+2]*3,ax=p[a],ay=p[a+1],az=p[a+2],bx=p[b]-ax,by=p[b+1]-ay,bz=p[b+2]-az,cx=p[c]-ax,cy=p[c+1]-ay,cz=p[c+2]-az;
  const nx=by*cz-bz*cy,ny=bz*cx-bx*cz,nz=bx*cy-by*cx,len=Math.hypot(nx,ny,nz);
  if(!Number.isFinite(len)||len<1e-8||(doubleSided?Math.abs(ny):ny)/len<=minUp)continue; // actual upward support only
  const minX=Math.floor((Math.min(ax,ax+bx,ax+cx)-1e-5)/step),maxX=Math.floor((Math.max(ax,ax+bx,ax+cx)+1e-5)/step),minZ=Math.floor((Math.min(az,az+bz,az+cz)-1e-5)/step),maxZ=Math.floor((Math.max(az,az+bz,az+cz)+1e-5)/step);
  const triangle={ax,ay,az,bx,by,bz,cx,cy,cz,det:-ny};
  for(let x=minX;x<=maxX;x++)for(let z=minZ;z<=maxZ;z++){const k=x+':'+z;if(!grid.has(k))grid.set(k,[]);grid.get(k).push(triangle);}
 }
 return (x,z)=>{let hit=null;for(const t of grid.get(cell(x,z))??[]){const dx=x-t.ax,dz=z-t.az,u=(dx*t.cz-dz*t.cx)/t.det,v=(t.bx*dz-t.bz*dx)/t.det;if(u< -1e-5||v< -1e-5||u+v>1+1e-5)continue;const y=t.ay+u*t.by+v*t.cy;if(Number.isFinite(y))hit=hit===null?y:Math.max(hit,y);}return hit;};
}
const FEED_BODY_RADIUS=.38;
const footprint=Array.from({length:16},(_,i)=>[Math.cos(i*Math.PI/8),Math.sin(i*Math.PI/8)]);
// Keep the existing feed station/presentation. Move only the actor body to
// the stable dry verge, within arm's reach of the actual rendered edge.
export function groundedPavedFeedAnchor(surface,center,edge,groundAt,pavementAt,isWater=()=>false,vergeGroundAt=null){
 if(!edge||!Number.isFinite(edge.laneAvailable)||edge.laneAvailable<0||edge.laneAvailable>.55||typeof groundAt!=='function'||typeof pavementAt!=='function'||typeof surface.heightAt!=='function')return null;
 const dx=edge.x-center.x,dz=edge.z-center.z,d=Math.hypot(dx,dz);if(d<1)return null;
 const nx=dx/d,nz=dz/d,xy=m=>[center.x+nx*m,center.z+nz*m],roadAt=m=>{const [x,z]=xy(m);return surface.heightAt(center,x,z,center.y);};
 if(!Number.isFinite(roadAt(d)))return null;
 let last=d,first=null;
 for(let m=d+.05;m<=d+1.55;m+=.05){if(!Number.isFinite(roadAt(m))){first=m;break;}last=m;}
 if(first===null)return null; // No measured edge, e.g. wide junction/apron.
 for(let i=0;i<8;i++){const m=(last+first)/2;if(Number.isFinite(roadAt(m)))last=m;else first=m;}
 const boundary=(last+first)/2,edgeY=roadAt(last);if(!Number.isFinite(edgeY))return null;
 for(const extra of [.50,.58]){ // A hand/bidon can still extend toward the road.
  const [x,z]=xy(boundary+extra);
  // Entire conservative body disc, not a single centerline or a hand point.
  const probes=[[0,0],...footprint.flatMap(([a,b])=>[[a*FEED_BODY_RADIUS,b*FEED_BODY_RADIUS],[a*FEED_BODY_RADIUS*.5,b*FEED_BODY_RADIUS*.5]])];
  const gravelCache=new Map(),gravel=(px,pz)=>{if(typeof vergeGroundAt!=='function')return null;const k=px+':'+pz;if(!gravelCache.has(k))gravelCache.set(k,vergeGroundAt(center,px,pz,Math.sign(edge.lane||1)));return gravelCache.get(k);};
  for(const kind of ['terrain','verge']){
   if(kind==='verge'&&typeof vergeGroundAt!=='function')continue;
   const ground=kind==='terrain'?groundAt:gravel;
   const y=ground(x,z);if(!Number.isFinite(y)||Math.abs(y-edgeY)>.35||isWater(x,z))continue;
   if(!probes.every(([a,b])=>{const px=x+a,pz=z+b,h=ground(px,pz);const gravelY=kind==='terrain'?gravel(px,pz):null;return Number.isFinite(h)&&(!Number.isFinite(gravelY)||gravelY<=h+.03)&&Math.abs(h-y)<=.12&&!isWater(px,pz)&&!Number.isFinite(surface.heightAt(center,px,pz,edgeY))&&!pavementAt(px,pz,edgeY);}))continue;
   return {...edge,x,y,z,lane:Math.sign(edge.lane||1)*(boundary+extra),laneAvailable:0,feedBodyOutside:true,feedRoadEdgeOffset:boundary,feedBodyClearance:extra-FEED_BODY_RADIUS,feedReachMeters:extra,...(kind==='verge'?{feedGround:'verge'}:{})};
  }
 }
 return null;
}

/** Sample a roadside handoff anchor on the rendered surface or at a narrow trail's verge. */
export function sampleFeedEdge(surface,ref,lane,groundAt,{pavementAt,isWater,vergeGroundAt}={}) {
  const center=surface.sample(ref,0,{});
  if(!center||center.kind==='deck'||crownRailBlocksFeed(center)||center.junctionProbe>0||center.windTurn||center.hillTurn||center.expeditionTurn||!Number.isFinite(lane))return null;
  if(center.kind==='sand'){
    const edge=surface.sample(ref,Math.sign(lane||1)*1.5,{});
    if(!edge)return null;
    const y=surface.heightAt(center,edge.x,edge.z,center.y);
    return Number.isFinite(y)?{...edge,y,laneAvailable:.3}:null;
  }
  if(center.kind==='trail'&&center.laneAvailable<1.3){
    const sign=Math.sign(lane||1), nx=-center.tz*sign,nz=center.tx*sign;
    // Find the actual triangle edge, including the varying trail width.
    let extent=0;
    for(let d=.1;d<=1.8;d+=.1){
      const h=surface.heightAt(center,center.x+nx*d,center.z+nz*d,center.y);
      if(!Number.isFinite(h))break;
      extent=d;
    }
    if(extent<.3||typeof groundAt!=='function')return null;
    const d=extent+.25,x=center.x+nx*d,z=center.z+nz*d,y=groundAt(x,z);
    if(!Number.isFinite(y)||Math.abs(y-center.y)>1.35)return null;
    for(const [dx,dz] of [[.12,0],[-.12,0],[0,.12],[0,-.12]]){
      const h=groundAt(x+dx,z+dz);
      if(!Number.isFinite(h)||Math.abs(h-y)>.18)return null;
    }
    return {...center,x,y,z,lane:sign*d,laneAvailable:.3};
  }
  const edge=surface.sample(ref,lane,{});
  return edge&&edge.kind!=='deck'?groundedPavedFeedAnchor(surface,center,edge,groundAt,pavementAt,isWater,vergeGroundAt):null;
}
