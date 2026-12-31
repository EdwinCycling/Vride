import {mergeAzureApproachPavement,mergeCrownApproachPavement} from './azure-bridge-approach.mjs?v=6';
import {mergeLeckSnowridgeForkPavement} from './leck-snowridge-fork.mjs?v=5';
// A few authored route fans. All bearings point out from the existing node in
// world X/Z; the logical graph, choice order, official distance and GPS remain.
const FANS=Object.freeze({
  // Darrowby's four connected village streets share one paved junction deck.
  // Bearings match the authored Herriot alignment in world x/z.
  'herriot-darrowby': {radius:9,coreRadius:5.5,flat:12,blend:32,shapeBearings:[73.07978,163.07978,253.07978,343.07978],
    arms:{'herriot-access':73.07978,'herriot-dales-road':163.07978,'herriot-askrigg-road':253.07978,'herriot-market-road':343.07978}},
  // Reeth has three actual, unequal-width arms. Keep their source axes; a
  // narrow single-owner fork fixes the former circle/ribbon vertical overlap.
  'herriot-reeth': {radius:6.9,coreRadius:3.3,flat:9,blend:48,shapeBearings:[-2.7,-156.0,53.0],shapeArmHalfWidths:[3.35,1.48,2.2],gradeX:-.00116,gradeZ:-.087,arms:{}},
  'bay-junction': { radius:6.4,
    // The Pienza access passes close to East Coast before separating. Keep
    // that shared fork at grade, then ease the climb in over the next 250 m.
    approaches:{'bay-to-pienza-high':{flat:150,blend:400}},
    arms:{ 'coast-west':-176,'windy-canyon':-99,'bay-to-coast-start':-137,'hill-to-bay':-51,'coast-east':22,'coast-to-track':70,'bay-to-pienza-high':154 } },
  // Only the fictional Alpine connector takes the rounded outward arm; the
  // track oval and the Mountain of Death approach retain their own alignments.
  'track-gate': { radius:6.4, flat:8, blend:20, arms:{ 'alpine-fork-to-track':-5 } },
  // Balance the fictional coast arm: keep the track through-line shallow,
  // and avoid a near-turnback from the unchanged valley-return carriageway.
  'track-alpine-junction': { radius:6.1, arms:{ 'coast-to-track':94,'alpine-fork-to-track':-108,'alpine-junction-to-stelvio-gate':177,'stelvio-valley-return':6 } },
  'hill-gate': { radius:6.1, arms:{ 'stelvio-gate-to-hill':7,'greenfell-descent':-34,'pine-trailhead-to-hill':113,'hill-to-bay':156 } },
  'pine-trailhead': { radius:4.7, arms:{ 'east-bay-to-pine-trailhead':14,'pine-trailhead-to-hill':148 } },
  'coast-start': { radius:5.5, arms:{ 'coast-west':-27,'bay-to-coast-start':-69,'coral-passage-access':63,'emerald-canopy-access':-173 } },
 'hill-summit': {radius:9.5,coreRadius:7.5,shapeBearings:[-85,-32,15,163],requires:'fjord-frost-access',arms:{'fjord-frost-access':-32}},
 'coral-passage-fork': {radius:12.5,flat:16,blend:36,shapeBearings:[-126,-29,151],arms:{'coral-passage-access':-126,'coral-passage':-29}},
 'emerald-canopy-fork': {radius:12.5,flat:16,blend:36,shapeBearings:[11,-83,97],arms:{'emerald-canopy-access':11,'emerald-canopy':-83}},
 'fjord-frost-fork': {radius:12.5,coreRadius:10.1,flat:16,blend:36,shapeBearings:[148,-115,65],arms:{'fjord-frost-access':148,'fjord-frost':-115}},
  // The measured native loops keep their plan geometry. Their access roads
  // share a short, level pavement at these two closely spaced forks.
  'alpine-valley-a': { radius:5.5, flat:19, blend:39, arms:{} },
  'leckhampton-b': { radius:5.5, flat:22, blend:44, arms:{} },
  'tuesday-flanders-start': {radius:5,flat:8,blend:70,arms:{}},
  'tuesday-flanders-junction': {radius:5,arms:{'leuven-to-tuesday-flanders':-145,'tuesday-flanders-access':130}},
  'tuesday-border-start': {radius:5.1,flat:8,blend:12.5,arms:{}},
  // Beyond one small apron, a returning recorded Pienza arm has its own
  // elevation. Restore the crossing correction before reaching that arm.
  'pienza-start': {radius:6.3,flat:6.8,blend:10.4,arms:{'bay-to-pienza-high':-119}}
});
const clamp=x=>Math.max(0,Math.min(1,x));
const smooth=t=>{t=clamp(t);return t*t*(3-2*t);};
const LIFT=.12;
const SIDE_EPS=1e-8;
export const STREET_FAN_IDS=Object.keys(FANS).filter(id=>Object.keys(FANS[id].arms).length);

export function fanTangent(nodeId,segmentId,atStart){
  const deg=FANS[nodeId]?.arms[segmentId];
  if(deg===undefined)return null;
  const angle=deg*Math.PI/180, sign=atStart?1:-1;
  return [Math.cos(angle)*sign,Math.sin(angle)*sign];
}

// Give the shared fork the exact same elevation for all of its connected arms.
// This only shapes the drawn road near a designated node, never a rider's
// distance, grade profile, speed or resistance. Separate higher roads not
// topologically incident to the fork do not take part.
export function connectStreetFanLevels(graph,heightAt){
  const hubs=new Map();
  const scenicNodes=new Set((graph.junctions??[]).filter(j=>j.scenicDynamicJunction&&/^scenicloop-/.test(j.id)).map(j=>j.id));
  for(const node of graph.nodes){
    let config=FANS[node.id];
    if(!config&&scenicNodes.has(node.id)){
      const arms=graph.segments.filter(s=>s.kind!=='sand'&&(s.from===node.id||s.to===node.id));
      const bearings=arms.map(s=>{
        const points=s.from===node.id?s.mapPoints:[...s.mapPoints].reverse(),a=points[0];
        const b=points.find(p=>Math.hypot(p[0]-a[0],p[1]-a[1])>=8)??points.at(-1);
        return Math.atan2(b[1]-a[1],b[0]-a[0])*180/Math.PI;
      });
      if(arms.length>=2)config={radius:14,coreRadius:5,flat:22,blend:48,shapeBearings:bearings};
      // Crown's fictional north fork does not reach 7m centreline separation
      // until ~53m. The measured residual overlap is at 40Ã¢â‚¬â€œ49m, beyond the
      // generic 22m shared plane. Extend only the two actual overlapping arms;
      // Crown-2, the node patch, route lengths and original source profiles stay.
      if(node.id==='scenicloop-crown-n3'&&arms.length===3&&arms.some(e=>e.id==='scenicloop-crown-3'&&e.from===node.id&&Math.abs(e.lengthMeters-5477.515256734044)<1e-6)&&arms.some(e=>e.id==='sceniclink-crown-sakura-north'&&e.from===node.id&&Math.abs(e.lengthMeters-9138.65517208462)<1e-6)&&arms.some(e=>e.id==='scenicloop-crown-2'&&e.to===node.id))config.approaches={'scenicloop-crown-3':{flat:58,blend:90},'sceniclink-crown-sakura-north':{flat:58,blend:90}};
      // Independent Sakura-Azure north fork: four arms, two outgoing roads
      // overlap until ~48m. Preserve both incoming arms and original profiles.
      if(node.id==='scenicloop-sakura-n3'&&arms.length===4&&arms.some(e=>e.id==='scenicloop-sakura-3'&&e.from===node.id&&Math.abs(e.lengthMeters-5352.839015836276)<1e-6)&&arms.some(e=>e.id==='sceniclink-sakura-azure-north'&&e.from===node.id&&Math.abs(e.lengthMeters-9084.694310912497)<1e-6)&&arms.some(e=>e.id==='scenicloop-sakura-2'&&e.to===node.id)&&arms.some(e=>e.id==='sceniclink-crown-sakura-north'&&e.to===node.id))config.approaches={'scenicloop-sakura-3':{flat:54,blend:85},'sceniclink-sakura-azure-north':{flat:54,blend:85}};
      // Independent incoming pair at the same Sakura node: recorded CPU lane
      // overlap at 23Ã¢â‚¬â€œ40m from the node, while separation reaches 7m at ~43m.
      // Keep the already corrected outgoing arms and both source axes intact.
      if(node.id==='scenicloop-sakura-n3'&&config?.approaches?.['scenicloop-sakura-3']&&arms.some(e=>e.id==='scenicloop-sakura-2'&&e.to===node.id&&Math.abs(e.lengthMeters-5262.074184863311)<1e-6)&&arms.some(e=>e.id==='sceniclink-crown-sakura-north'&&e.to===node.id&&Math.abs(e.lengthMeters-9138.65517208462)<1e-6))config.approaches={...config.approaches,'scenicloop-sakura-2':{flat:48,blend:76},'sceniclink-crown-sakura-north':{flat:48,blend:76}};
    }
    if(!config)continue;
    if(config.requires&&!graph.segments.some(s=>s.id===config.requires))continue;
    const connected=graph.segments.filter(s=>s.kind!=='sand' && (s.from===node.id||s.to===node.id));
    if(connected.length<2)continue;
    const first=connected[0],meters=first.from===node.id?0:first.lengthMeters;
    const base=Number.isFinite(Number(node.elevationMeters))?Number(node.elevationMeters):heightAt(first.elevationProfile,meters);
    // Keep the separately ray-tested sand handover at Coast Start flush.
    const y=base+(node.id==='coast-start'?.108:LIFT);
    const plane=config.gradeX===undefined?null:(x,z)=>y+config.gradeX*(x-node.x)+config.gradeZ*(z-node.y);
    const count=config.shapeBearings?72:28;
    const patch=Array.from({length:count},(_,i)=>{
      const a=i/count*2*Math.PI,x=Math.cos(a),z=Math.sin(a);
      let radius=config.radius;
      if(config.shapeBearings){
        const smoothMax=(a,b,k)=>Math.max(a,b)+Math.max(k-Math.abs(a-b),0)**2/(4*k);
        const smoothMin=(a,b,k)=>-smoothMax(-a,-b,k);
        // Three-way turning lines cut across the inner arm fillet. The paved core
        // must include the complete axle sweep, not just the centre of the fork.
        radius=config.coreRadius??7.5;
        for(let j=0;j<config.shapeBearings.length;j++){
          const bearing=config.shapeBearings[j],d=a-bearing*Math.PI/180;
          if(Math.cos(d)<=0)continue;
          const arm=smoothMin(config.radius,(config.shapeArmHalfWidths?.[j]??3.8)/Math.max(.001,Math.abs(Math.sin(d))),1.2);
          radius=smoothMax(radius,arm,1.3);
        }
      }
      const px=Math.fround(node.x+x*radius),pz=Math.fround(node.y+z*radius);
      return [px,plane?.(px,pz)??y,pz,.5+x*radius/config.radius*.43,.5+z*radius/config.radius*.43];
    });
    hubs.set(node.id,{id:node.id,x:node.x,y,z:node.y,radius:config.radius,shaped:!!config.shapeBearings,flat:config.flat??19,blend:config.blend??39,approaches:config.approaches??{},patch,...(plane?{heightAt:plane}:{})});
  }
  for(const segment of graph.segments){
    const start=hubs.get(segment.from),end=hubs.get(segment.to);
    if((!start&&!end)||segment.kind==='sand')continue;
    const points=segment.mapPoints;
    const along=new Float64Array(points.length);
    for(let i=1;i<points.length;i++)along[i]=along[i-1]+Math.hypot(points[i][0]-points[i-1][0],points[i][1]-points[i-1][1]);
    const total=along.at(-1),shared=segment.sharedRoad,oldHeight=segment.surfaceElevation,oldVertex=segment.surfaceVertexElevation;
    const centerAt=ratio=>{const station=ratio*total;let lo=0,hi=along.length-1;while(hi-lo>1){const mid=(lo+hi)>>1;if(along[mid]<=station)lo=mid;else hi=mid;}const t=(station-along[lo])/(along[hi]-along[lo]||1);return [points[lo][0]+(points[hi][0]-points[lo][0])*t,points[lo][1]+(points[hi][1]-points[lo][1])*t];};
    const blendAt=(ratio)=>{
      const distance=ratio*total;
      const startShape=start?.approaches[segment.id]??start,endShape=end?.approaches[segment.id]??end;
      if(start&&distance<startShape.blend)return [start,1-smooth((distance-startShape.flat)/(startShape.blend-startShape.flat))];
      if(end&&total-distance<endShape.blend)return [end,1-smooth((total-distance-endShape.flat)/(endShape.blend-endShape.flat))];
      // Two later laps cross the very same Flemish start pavement. They are
      // clipped to the original owner's triangles, so ease toward its physical
      // height before the clip edge, just as when riding out from the gate.
      // Real higher flyovers and the remaining GPX path are deliberately excluded.
      if(segment.id==='tuesday-flanders-route'&&start?.id==='tuesday-flanders-start'&&shared){
        const m=ratio*segment.lengthMeters;
        if(Math.abs(m-8816)<85||Math.abs(m-17631)<85){
          const p=shared.sample(ratio),dist=Math.hypot(p.x-start.x,p.z-start.z);
          if(dist<start.blend)return [start,1-smooth((dist-start.flat)/(start.blend-start.flat))];
        }
      }
      return null;
    };
    segment.surfaceElevation=ratio=>{
      const base=oldHeight?.(ratio)??segment.nativePoseAt?.(ratio*segment.lengthMeters)?.y??shared?.sample(ratio).y??heightAt(segment.elevationProfile,ratio*segment.lengthMeters);
      const influence=blendAt(ratio);
      if(!influence)return base;
      const hub=influence[0],target=hub.heightAt?hub.heightAt(...centerAt(ratio)):hub.y;
      return base+(target-LIFT-base)*influence[1];
    };
    // Corners use the same planar junction rather than letting an already
    // corrected terrain camber intersect a neighbouring branch at the node.
    if(oldVertex||start?.heightAt||end?.heightAt)segment.surfaceVertexElevation=(ratio,x,z,centerY)=>{
      const influence=blendAt(ratio),old=oldVertex?.(ratio,x,z,centerY)??centerY;
      if(!influence)return old;
      const hub=influence[0],cross=hub.heightAt?hub.heightAt(x,z)-hub.heightAt(...centerAt(ratio)):0;
      return centerY+(old-centerY)*(1-influence[1])+cross*influence[1];
    };
  }
  return hubs;
}

const side=(a,b,p)=>(b[0]-a[0])*(p[2]-a[2])-(b[2]-a[2])*(p[0]-a[0]);
const area=p=>p.slice(1,-1).reduce((sum,b,i)=>sum+side(p[0],b,p[i+2]),0);
const bounds=p=>[Math.min(...p.map(v=>v[0])),Math.min(...p.map(v=>v[2])),Math.max(...p.map(v=>v[0])),Math.max(...p.map(v=>v[2]))];
const contains=(clip,p)=>clip.every((a,i)=>side(a,clip[(i+1)%clip.length],p)>=-SIDE_EPS);
const normalize=polygon=>area(polygon)<0?[...polygon].reverse():polygon;
export const pointOnStreetFan=(hub,x,z)=>{
  if(!hub.shaped)return contains(hub.patch,[x,0,z]);
  const center=[hub.x,hub.y,hub.z],p=[x,0,z];
  return hub.patch.some((a,i)=>contains(normalize([center,a,hub.patch[(i+1)%hub.patch.length]]),p));
};
const overlap=(a,b)=>a[0]<b[2]+SIDE_EPS&&a[2]+SIDE_EPS>b[0]&&a[1]<b[3]+SIDE_EPS&&a[3]+SIDE_EPS>b[1];
function subtract(poly, clip){
  let inner=poly;const outside=[];
  for(let k=0;k<clip.length;k++){
    const a=clip[k],b=clip[(k+1)%clip.length],lo=[],hi=[];
    for(let i=0;i<inner.length;i++){
      const p=inner[i],q=inner[(i+1)%inner.length], dp=side(a,b,p),dq=side(a,b,q);
      if(dp>=-SIDE_EPS)hi.push(p);if(dp<=SIDE_EPS)lo.push(p);
      if((dp>SIDE_EPS&&dq< -SIDE_EPS)||(dp< -SIDE_EPS&&dq>SIDE_EPS)){
        const t=dp/(dp-dq),r=p.map((v,j)=>v+(q[j]-v)*t);hi.push(r);lo.push(r);
      }
    }
    if(Math.abs(area(lo))>1e-6)outside.push(lo);
    inner=hi;
    if(Math.abs(area(inner))<1e-6)return [poly];
  }
  return outside;
}

export function createJunctionDeckClipper(hub){
  const plane=(x,z)=>hub.heightAt?.(x,z)??hub.y, ranges=[];
  function own(polygon){const p=normalize(polygon);ranges.push({p,b:bounds(p)});}
  if(hub.shaped){
    const center=[hub.x,hub.y,hub.z];
    for(let i=0;i<hub.patch.length;i++)own([center,hub.patch[i],hub.patch[(i+1)%hub.patch.length]]);
  }else own(hub.patch);
  function clip(subject){
    if(subject.some(v=>Math.abs(v[1]-plane(v[0],v[2]))>.055))return [subject];
    const b=bounds(subject);let parts=[subject];
    for(const entry of ranges){
      if(!overlap(b,entry.b))continue;
      parts=parts.flatMap(piece=>subtract(piece,entry.p));if(!parts.length)break;
    }
    return parts;
  }
  function height(x,z){
    const p=[x,0,z];
    return ranges.some(({p:poly,b})=>overlap([x,z,x,z],b)&&contains(poly,p))?plane(x,z):undefined;
  }
  return {own,clip,height};
}

// Dedicated planar owner for the physical Hill Gate ring: the ten entry/exit
// arcs merge into the annulus, not into duplicate asphalt. Five graded tails
// only contribute their first flat seam rows. Spatial buckets keep native
// rider contact queries local even though the entire ring has one owner.
export function mergeHillRoundaboutPavement(layouts,existing){return mergePhysicalRoundaboutPavement(layouts,existing,{roleKey:'hillRoundaboutPhysical',count:25,level:100,name:'Hill Gate'});}
export function mergePineTrailheadPavement(layouts,existing){return mergePhysicalRoundaboutPavement(layouts,existing,{roleKey:'pineRoundaboutPhysical',count:20,level:30.8,name:'Pine Hollow'});}
export function mergePhysicalRoundaboutPavement(layouts,existing,{roleKey,count,level,name}){
  const roles=['ring','entry','exit','tail'];
  const selected=[...layouts.values()].filter(l=>roles.includes(l.segment[roleKey])).sort((a,b)=>roles.indexOf(a.segment[roleKey])-roles.indexOf(b.segment[roleKey])||a.segment.id.localeCompare(b.segment.id));
  if(!selected.length)return existing;
  if(selected.length!==count)throw Error('Incomplete '+name+' roundabout pavement');
  const plane=Math.fround(level+.12),cell=4,bins=new Map(),entries=[];
  const keys=b=>{const out=[];for(let x=Math.floor(b[0]/cell);x<=Math.floor(b[2]/cell);x++)for(let z=Math.floor(b[1]/cell);z<=Math.floor(b[3]/cell);z++)out.push(x+':'+z);return out;};
  const query=b=>[...new Set(keys(b).flatMap(k=>bins.get(k)??[]))].map(i=>entries[i]).filter(e=>overlap(e.b,b));
  const own=(poly,order)=>{const p=normalize(poly),b=bounds(p),i=entries.length;entries.push({p,b,order});for(const k of keys(b)){if(!bins.has(k))bins.set(k,[]);bins.get(k).push(i);}};
  const planar=tri=>tri.every(v=>Math.abs(v[1]-plane)<1e-6);
  const clip=(tri,order)=>{if(!planar(tri))return[tri];let parts=[tri];for(const e of query(bounds(tri))){if(e.order>=order)continue;parts=parts.flatMap(p=>subtract(p,e.p));if(!parts.length)break;}return parts;};
  const height=(x,z)=>{const p=[x,0,z];for(const i of bins.get(Math.floor(x/cell)+':'+Math.floor(z/cell))??[]){const e=entries[i];if(x>=e.b[0]-SIDE_EPS&&x<=e.b[2]+SIDE_EPS&&z>=e.b[1]-SIDE_EPS&&z<=e.b[3]+SIDE_EPS&&contains(e.p,p))return plane;}return undefined;};
  for(const [order,l] of selected.entries()){
    const old=existing.get(l.segment.id),role=l.segment[roleKey],near=ratio=>role!=='tail'||ratio*l.mapLength<=.35+.3;
    for(const run of l.chunks.flatMap(c=>c.runs)){
      const step=(run.to-run.from)/run.steps;for(let i=1;i<=run.steps;i++){
        const r=run.from+step*i;if(!near(r))continue;const a=l.row(r-step),b=l.row(r);
        for(const tri of [[a.a,a.b,b.a],[a.b,b.b,b.a]])if(planar(tri))for(const p of old?.clip(r,tri)??[tri])for(const q of clip(p,order))if(Math.abs(area(q))>1e-7)own(q,order);
      }
    }
    const clipCache=new Map();const clipped=(r,tri)=>{if(!near(r)||!planar(tri))return old?.clip(r,tri)??[tri];const key=r+'|'+tri.map(v=>v.join(',')).join('|');if(!clipCache.has(key))clipCache.set(key,(old?.clip(r,tri)??[tri]).flatMap(p=>clip(p,order)));return clipCache.get(key);};
    existing.set(l.segment.id,{isSeam:r=>near(r)||old?.isSeam(r),clip:clipped,surfaceHeight:(x,z,y)=>{const a=old?.surfaceHeight(x,z,y),b=Math.abs(y-plane)<.16?height(x,z):undefined;return b===undefined?a:a===undefined||Math.abs(b-y)<Math.abs(a-y)?b:a;}});
  }
  return existing;
}

// Only a few rows of each joined branch are considered. Earlier branches own
// the shared planar triangles, not a second render layer. The same membership
// is supplied to rider footprint queries and static audits.
export function mergeStreetFanPavement(layouts,hubs,existing){
  const rules=new Map();
  for(const hub of hubs.values()){
    const incident=[...layouts.values()].filter(l=>l.kind!=='sand'&&(l.segment.from===hub.id||l.segment.to===hub.id));
    // At Pine the thin trail remains dirt outside the common asphalt.
    incident.sort((a,b)=>(a.kind==='trail')-(b.kind==='trail'));
    const owner=createJunctionDeckClipper(hub), added=[];
    // Include all arms in the ownership pass wherever an extended level
    // approach may overlap them. Non-planar triangles remain untouched.
    const rangeM=Math.max(hub.flat,...Object.values(hub.approaches??{}).map(a=>a.flat))+6;
    for(const layout of incident){
      const {id,from,to}=layout.segment;
      const range=rangeM/Math.max(1,layout.mapLength);
      const near=ratio=>(from===hub.id&&ratio<=range)||(to===hub.id&&ratio>=1-range);
      // Freeze preceding ownership for this arm; it must not clip itself.
      const earlier=createJunctionDeckClipper(hub);
      for(const polygon of added)earlier.own(polygon);
      if(!rules.has(id))rules.set(id,[]);
      rules.get(id).push({near,clip:earlier.clip,owner,hub,rangeM});
      const input=existing.get(id);
      for(const run of layout.chunks.flatMap(c=>c.runs)){
        const span=(run.to-run.from)/run.steps;
        let spans=[];
        if(from===hub.id)spans.push([1,Math.min(run.steps,Math.ceil((range-run.from)/span))]);
        if(to===hub.id)spans.push([Math.max(1,Math.floor((1-range-run.from)/span)),run.steps]);
        for(const [a,b] of spans){
          for(let i=a;i<=b;i++){
            const ratio=run.from+span*i;
            if(!near(ratio))continue;
            const p=layout.row(run.from+span*(i-1)),q=layout.row(ratio);
            for(const tri of [[p.a,p.b,q.a],[p.b,q.b,q.a]]){
              if(tri.some(v=>Math.abs(v[1]-(hub.heightAt?.(v[0],v[2])??hub.y))>1e-4))continue;
              for(const part of input?.clip(ratio,tri)??[tri]){
                earlier.clip(part).forEach(fragment=>{added.push(fragment);owner.own(fragment);});
              }
            }
          }
        }
      }
    }
  }
  for(const [id,matches] of rules){
    const old=existing.get(id);
    existing.set(id,{
      isSeam:ratio=>old?.isSeam(ratio)||matches.some(({near})=>near(ratio)),
      clip:(ratio,tri)=>matches.filter(({near})=>near(ratio)).reduce((pieces,rule)=>pieces.flatMap(rule.clip),old?.clip(ratio,tri)??[tri]),
      surfaceHeight:(x,z,y)=>{
        let best=old?.surfaceHeight(x,z,y);
        for(const {hub,owner,rangeM} of matches){
          if(Math.hypot(x-hub.x,z-hub.z)>rangeM||Math.abs(y-(hub.heightAt?.(x,z)??hub.y))>.13)continue;
          const next=owner.height(x,z);
          if(next!==undefined&&(best===undefined||Math.abs(y-next)<Math.abs(y-best)))best=next;
        }
        return best;
      }
    });
  }
  return mergeHillRoundaboutPavement(layouts,mergeCrownApproachPavement(layouts,mergeAzureApproachPavement(layouts,mergeLeckSnowridgeForkPavement(layouts,existing))));
}
