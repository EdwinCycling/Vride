// Exposed mountain roads need earth or a retaining wall under the pavement.
// The continent-scale grid is too coarse to raise a high hairpin without
// burying its lower neighbour. These local solids use the actual road line and
// reach the base ground, independent of graphics quality and trainer elevation.
const ALPINE_IDS = new Set(['stelvio-ai-climb', 'stelvio-ridge-continuation', 'stelvio-valley-return']);
// Authored Tuscan roads and gateways need ordinary screened supports, not Alpine walls.
const TUSCAN_IDS = new Set(['pienza-route','pienza-close','border-finish-to-pienza-low','border-start-to-pienza-low']);
// A confirmed exposed shelf on the recorded Borderlands pavement, not the synthetic closure.
const REPORTED_GAPS = new Map([
 ['tuesday-border-route', [906, 994]]
]);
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
function clearFootprint(index, anchors, shape) {
 const reach=6, top=Math.max(...anchors.map(a=>a.y)), minStation=Math.min(...anchors.map(a=>a.segmentProgressMeters)), maxStation=Math.max(...anchors.map(a=>a.segmentProgressMeters));
 const xs=shape.map(p=>p.x), zs=shape.map(p=>p.z);
 for (const i of index.queryRect(Math.min(...xs)-reach,Math.min(...zs)-reach,Math.max(...xs)+reach,Math.max(...zs)+reach)) {
  const a=index.points[i], b=index.points[i+1];
  if(a.kind==='sand'||Math.min(a.y,b.y)>top-2.5)continue;
  if(a.segmentId===anchors[0].segmentId && a.segmentProgressMeters>=minStation-14 && a.segmentProgressMeters<=maxStation+14)continue;
  const clearance=roadHalfWidth(a)+obstaclePadding;
  if(shape.length===3&&(inside(a,shape)||inside(b,shape)))return false;
  for(let j=0;j<shape.length-1+(shape.length===3);j++)if(distLine(shape[j],shape[(j+1)%shape.length],a,b)<clearance)return false;
 }
 return true;
}
const offset=(p,d,y)=>({x:p.x-p.tz*d,y,z:p.z+p.tx*d});
// Undulating shelves share pavement and terrain contact points with the old
// profile. Vary their phase along the road, not their footprint near hairpins.
export function alpineRetainingProfile(t,phase,strength){
  if(t<=0||t>=1||strength<=0)return t;
  const envelope=Math.sin(Math.PI*t);
  return t+Math.min(1,strength)*envelope*(.052*Math.sin(Math.PI*4*t+phase)+.014*Math.sin(Math.PI*2*t-phase*.65));
}
function sidesAt(p,groundHeight,index) {
 return [-1,1].map(side=>{
   const top=p.y+.015, edge=offset(p,side*3.65,top);
   const gap=top-groundHeight(edge.x,edge.z);
   // Broaden only the deep upper-Alpine faces. Keep the nose tucked into
   // the road edge and merge the toe back into the real terrain. Constraints
   // below still shrink the profile aggressively above another road.
   const w=ALPINE_IDS.has(p.segmentId)?clamp((gap-26)/28,0,1):0, deep=w*w*(3-2*w);
   const spread=.93+.08*Math.sin(p.x*.017+p.z*.013+side*.8)+.065*Math.sin(p.x*.041-p.z*.031);
   const standardReach=clamp(gap*1.35,0,29), maxReach=standardReach*(1-deep)+clamp(gap*1.95*spread,23,68)*deep;
   let reach=maxReach;
   if(gap>1 && maxReach>2){
     // Setbacks are selected before emitting any triangles. A second, exact
     // footprint test below guards the span between stations on tight bends.
     const clear = meters=>clearFootprint(index,[p],[edge,offset(p,side*(3.65+meters),top)]);
     if(!clear(reach)){
       let lo=0,hi=reach;
       for(let step=0;step<7;step++){
         const middle=(lo+hi)*.5;
         if(clear(middle))lo=middle;else hi=middle;
       }
       reach=Math.max(0,lo-.05);
     }
   }
   const toe=offset(p,side*(3.65+reach),top);
   toe.y=Math.min(top-.60,groundHeight(toe.x,toe.z)-.38);
   const stone=gap>2.3 && reach<Math.min(gap*.74,28);
   const rings=[edge];
   for(const t of [.13,.29,.45,.62,.77,.89]) {
     const wall=ALPINE_IDS.has(p.segmentId)&&p.y>=800?clamp((gap-4)/13,0,1)*clamp((p.y-800)/60,0,1):0;
     const phase=p.x*.044-p.z*.031+Math.sin(p.z*.062)*.9+side*.8;
     const band=alpineRetainingProfile(t,phase,wall*(stone?1:.70));
     const f=stone?band:.45*band+.55*band*band*(3-2*band);
     const rock=.50+.24*Math.sin(p.x*.095+p.z*.047+t*5)+.19*Math.sin(p.z*.122-p.x*.06+t*7);
     const relief=stone?0:Math.min(1.05+3.65*deep,reach*.075)*Math.sin(t*Math.PI)*(rock-.4);
     rings.push(offset(p,side*(3.65+t*reach),top+(toe.y-top)*f+relief));
   }
   rings.push(toe);
   return {edge,rings,gap,stone};
 });
}

export function buildStelvioRoadSupports({samples,index,groundHeight,pavementVisible=()=>true,additionalIds=[],minGapOverrides={},subMeterContactIds=[]}) {
 const result=[],extraIds=new Set(additionalIds),subMeterIds=new Set(subMeterContactIds);
 let points=[], activeId=null;
 const finish=()=>{
  if(points.length<2){points=[];return;}
  const minGap=Math.max(subMeterIds.has(activeId)?.15:.4,Number(minGapOverrides[activeId])||.4);
  const plan=points.map(p=>sidesAt(p,groundHeight,index));
  for(let start=0; start<points.length-1;start+=100){
    const verts=[],uv=[],indices=[],stoneWeights=[],vertexIds=new Map();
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
      if(horizontal(p,q)<1e-5 || !pavementVisible(p,q))continue;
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
          if(clearFootprint(index,anchors,face)){add(...face,stone);any=true;}
        }
      }
      if(any){
        supported++;
        // Cover the crown beneath the (separate) pavement to avoid seeing sky through the
        // top shoulder and carry the deck's full width where there is solid ground/walls.
        const [l,r]=pairs[0],[nl,nr]=pairs[1];
        for(const face of [[l.edge,r.edge,nl.edge],[r.edge,nr.edge,nl.edge]]) {
          if(clearFootprint(index,anchors,face))add(...face,false);
        }
      } else if(pairs.flat().some(p=>p.gap>=minGap)) omitted++;
    }
    if(verts.length)result.push({segmentId:activeId,from:points[start].segmentProgressMeters,to:points[end].segmentProgressMeters,positions:new Float32Array(verts),stoneWeights:new Uint8Array(stoneWeights),uv:new Float32Array(uv),indices:new Uint16Array(indices),omitted,supported});
  }
  points=[];
 };
 for(const point of samples){
   if(activeId!==point.segmentId){finish();activeId=point.segmentId;}
   const gap=REPORTED_GAPS.get(activeId);
   if(ALPINE_IDS.has(activeId)||TUSCAN_IDS.has(activeId)||extraIds.has(activeId)||(gap&&point.segmentProgressMeters>=gap[0]&&point.segmentProgressMeters<=gap[1]))points.push(point);
 }
 finish();
 return result;
}
