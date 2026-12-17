// A few authored route fans. All bearings point out from the existing node in
// world X/Z; the logical graph, choice order, official distance and GPS remain.
const FANS=Object.freeze({
  'bay-junction': { radius:6.4, arms:{ 'coast-west':-176,'windy-canyon':-99,'bay-to-coast-start':-137,'hill-to-bay':-51,'coast-east':22,'coast-to-track':70 } },
  'track-alpine-junction': { radius:6.1, arms:{ 'coast-to-track':66,'alpine-fork-to-track':-108,'alpine-junction-to-stelvio-gate':177,'stelvio-valley-return':6,'alpine-junction-to-gpx-gateway':-150 } },
  'hill-gate': { radius:6.1, arms:{ 'stelvio-gate-to-hill':7,'greenfell-descent':-34,'pine-trailhead-to-hill':113,'hill-to-bay':156 } },
  'pine-trailhead': { radius:4.7, arms:{ 'east-bay-to-pine-trailhead':14,'pine-trailhead-to-hill':148 } },
  'coast-start': { radius:5.5, arms:{ 'coast-west':-27,'bay-to-coast-start':-69 } },
  'tuesday-flanders-start': {radius:5,flat:8,blend:70,arms:{}},
  'tuesday-flanders-junction': {radius:5,arms:{}},
  'tuesday-border-start': {radius:5.1,flat:8,blend:12.5,arms:{}},
  // Beyond one small apron, a returning recorded Pienza arm has its own
  // elevation. Restore the crossing correction before reaching that arm.
  'pienza-start': {radius:6.3,flat:6.8,blend:10.4,arms:{}}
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
  for(const node of graph.nodes){
    const config=FANS[node.id];if(!config)continue;
    const connected=graph.segments.filter(s=>s.kind!=='sand' && (s.from===node.id||s.to===node.id));
    if(connected.length<2)continue;
    const first=connected[0],meters=first.from===node.id?0:first.lengthMeters;
    const base=Number.isFinite(Number(node.elevationMeters))?Number(node.elevationMeters):heightAt(first.elevationProfile,meters);
    // Keep the separately ray-tested sand handover at Coast Start flush.
    const y=base+(node.id==='coast-start'?.108:LIFT);
    const patch=Array.from({length:28},(_,i)=>{
      const a=i/28*2*Math.PI,x=Math.cos(a),z=Math.sin(a);
      return [Math.fround(node.x+x*config.radius),y,Math.fround(node.y+z*config.radius),.5+x*.43,.5+z*.43];
    });
    hubs.set(node.id,{id:node.id,x:node.x,y,z:node.y,radius:config.radius,flat:config.flat??19,blend:config.blend??39,patch});
  }
  for(const segment of graph.segments){
    const start=hubs.get(segment.from),end=hubs.get(segment.to);
    if((!start&&!end)||segment.kind==='sand')continue;
    const points=segment.mapPoints;
    const along=new Float64Array(points.length);
    for(let i=1;i<points.length;i++)along[i]=along[i-1]+Math.hypot(points[i][0]-points[i-1][0],points[i][1]-points[i-1][1]);
    const total=along.at(-1),shared=segment.sharedRoad,oldHeight=segment.surfaceElevation,oldVertex=segment.surfaceVertexElevation;
    const blendAt=(ratio)=>{
      const distance=ratio*total;
      if(start&&distance<start.blend)return [start,1-smooth((distance-start.flat)/(start.blend-start.flat))];
      if(end&&total-distance<end.blend)return [end,1-smooth((total-distance-end.flat)/(end.blend-end.flat))];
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
      const base=oldHeight?.(ratio)??shared?.sample(ratio).y??heightAt(segment.elevationProfile,ratio*segment.lengthMeters);
      const influence=blendAt(ratio);
      return influence?base+(influence[0].y-LIFT-base)*influence[1]:base;
    };
    // Corners use the same planar junction rather than letting an already
    // corrected terrain camber intersect a neighbouring branch at the node.
    if(oldVertex)segment.surfaceVertexElevation=(ratio,x,z,centerY)=>{
      const influence=blendAt(ratio);
      return influence ? centerY+(oldVertex(ratio,x,z,centerY)-centerY)*(1-influence[1]) : oldVertex(ratio,x,z,centerY);
    };
  }
  return hubs;
}

const side=(a,b,p)=>(b[0]-a[0])*(p[2]-a[2])-(b[2]-a[2])*(p[0]-a[0]);
const area=p=>p.slice(1,-1).reduce((sum,b,i)=>sum+side(p[0],b,p[i+2]),0);
const bounds=p=>[Math.min(...p.map(v=>v[0])),Math.min(...p.map(v=>v[2])),Math.max(...p.map(v=>v[0])),Math.max(...p.map(v=>v[2]))];
const contains=(clip,p)=>clip.every((a,i)=>side(a,clip[(i+1)%clip.length],p)>=-SIDE_EPS);
const normalize=polygon=>area(polygon)<0?[...polygon].reverse():polygon;
export const pointOnStreetFan=(hub,x,z)=>contains(hub.patch,[x,0,z]);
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
  const plane=hub.y, ranges=[];
  function own(polygon){const p=normalize(polygon);ranges.push({p,b:bounds(p)});}
  own(hub.patch);
  function clip(subject){
    if(subject.some(v=>Math.abs(v[1]-plane)>.055))return [subject];
    const b=bounds(subject);let parts=[subject];
    for(const entry of ranges){
      if(!overlap(b,entry.b))continue;
      parts=parts.flatMap(piece=>subtract(piece,entry.p));if(!parts.length)break;
    }
    return parts;
  }
  function height(x,z){
    const p=[x,0,z];
    return ranges.some(({p:poly,b})=>overlap([x,z,x,z],b)&&contains(poly,p))?plane:undefined;
  }
  return {own,clip,height};
}

// The left shoulder of the short Pienza departure touches an existing
// recorded road just beyond the shared apron. The recorded owner stays put;
// it owns the small touched area and also provides the actual tyre support.
export function connectOwnedPienzaApproach(layouts,clippers){
  const link=layouts.get('pienza-to-leuven'),owner=clippers.get('pienza-route');
  if(!link||!owner?.forConnector)return;
  const owned=ratio=>ratio*link.segment.lengthMeters>=6&&ratio*link.segment.lengthMeters<=31;
  clippers.set(link.segment.id,owner.forConnector(owned));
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
    for(const layout of incident){
      const {id,from,to}=layout.segment;
      const range=(hub.flat+6)/Math.max(1,layout.mapLength);
      const near=ratio=>(from===hub.id&&ratio<=range)||(to===hub.id&&ratio>=1-range);
      // Freeze preceding ownership for this arm; it must not clip itself.
      const earlier=createJunctionDeckClipper(hub);
      for(const polygon of added)earlier.own(polygon);
      if(!rules.has(id))rules.set(id,[]);
      rules.get(id).push({near,clip:earlier.clip,owner,hub});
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
              if(tri.some(v=>Math.abs(v[1]-hub.y)>1e-4))continue;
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
        for(const {hub,owner} of matches){
          if(Math.hypot(x-hub.x,z-hub.z)>hub.flat+5||Math.abs(y-hub.y)>.13)continue;
          const next=owner.height(x,z);
          if(next!==undefined&&(best===undefined||Math.abs(y-next)<Math.abs(y-best)))best=next;
        }
        return best;
      }
    });
  }
  return existing;
}
