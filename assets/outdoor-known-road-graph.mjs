/** Local graph of owner-authorized original bicycle GPS geometry. No IO, road provider or inferred crossings. */
const EARTH=6371008.8,R=Math.PI/180;
const privateGraphs=new WeakMap();
const finite=(v,min,max)=>typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max;
const exactXY=(a,b)=>a[0]===b[0]&&a[1]===b[1];
const coordinate=p=>{
 if(!Array.isArray(p)||!finite(p[0],-180,180)||!finite(p[1],-90,90)||(p[2]!=null&&!finite(p[2],-12000,10000)))throw new RangeError('original GPS coordinate required [lon,lat,elevation|null]');
 return Object.freeze([p[0],p[1],p[2]??null]);
};
function length(a,b){
 const la=a[1]*R,lb=b[1]*R,dl=(b[0]-a[0])*R;
 const h=Math.sin((lb-la)/2)**2+Math.cos(la)*Math.cos(lb)*Math.sin(dl/2)**2;
 return 2*EARTH*Math.asin(Math.sqrt(Math.max(0,Math.min(1,h))));
}
const idOk=s=>typeof s==='string'&&s.trim().length>0&&s.length<=128;
export function knownNodeId(trackId,segmentIndex,pointIndex){
 if(!idOk(trackId)||!Number.isInteger(segmentIndex)||segmentIndex<0||!Number.isInteger(pointIndex)||pointIndex<0)throw new RangeError('original track/segment/point reference required');
 return encodeURIComponent(trackId)+'|'+segmentIndex+'|'+pointIndex;
}
const xy=p=>JSON.stringify([p[0],p[1]]);
const physicalKey=(a,b)=>[xy(a),xy(b)].sort().join('~');
const errorResult=(status,reason)=>({status,reason,newRoadMeters:0});
function metadata(raw){
 const prov=['owner-confirmed','source-verified'].includes(raw?.provenance)?raw.provenance:null;
 const surface=prov&&['paved','unpaved'].includes(raw?.surface)?raw.surface:'unknown';
 const ferry=prov&&typeof raw?.ferry==='boolean'?raw.ferry:null;
 return {surface,ferry,metadataProvenance:prov};
}
/** A junction must name existing vertex references, exactly match lon/lat and explicitly be owner-confirmed.
 * Known altitude mismatch >2m is contradictory. Unknown altitude may only join with explicit confirmation;
 * the caller must establish physical same-place access, not assume based on XY. */
export function compileKnownRoadGraph({tracks=[],junctions=[],maxEdgeMeters=250,maxNodes=200000,maxJunctionElevationGapMeters=2}={}){
 if(!Array.isArray(tracks)||!tracks.length||tracks.length>1000||!Array.isArray(junctions)||junctions.length>20000||!finite(maxEdgeMeters,10,10000)||!Number.isInteger(maxNodes)||!finite(maxNodes,2,500000)||!finite(maxJunctionElevationGapMeters,0,2))throw new RangeError('bounded original-track graph required');
 const vertices=new Map(),edges=new Map(),trackMap=new Map(),parent=new Map();
 function find(id){let p=parent.get(id);if(p===undefined)throw new RangeError('unknown junction reference');while(p!==parent.get(p))p=parent.get(p);let x=id;while(parent.get(x)!==p){const n=parent.get(x);parent.set(x,p);x=n;}return p;}
 function join(ids){
   const roots=[...new Set(ids.map(find))].sort();
   if(roots.length<2)return;
   const dest=roots[0];for(const root of roots.slice(1))parent.set(root,dest);
 }
 function assertShared(ids){
   const first=vertices.get(ids[0]);if(!first)throw new RangeError('unknown shared vertex');
   let low=Infinity,high=-Infinity;
   for(const id of ids){const v=vertices.get(id);if(!v||!exactXY(first.point,v.point))throw new RangeError('junction must have exact identical horizontal coordinates');if(v.point[2]!==null){low=Math.min(low,v.point[2]);high=Math.max(high,v.point[2]);}}
   if(high-low>maxJunctionElevationGapMeters)throw new RangeError('junction altitude conflict - possible bridge/underpass');
 }
 for(const t of tracks){
   if(!idOk(t?.id)||trackMap.has(t.id)||t.source!=='owner-original-file'||t.permission!==true||t.world!=='outdoor'||!Array.isArray(t.segments)||!t.segments.length||t.segments.length>10000)throw new RangeError('verified owner-authorized original outdoor track required');
   const segmentRecords=[];trackMap.set(t.id,segmentRecords);
   for(let si=0;si<t.segments.length;si++){
     const s=t.segments[si];
     if(!Array.isArray(s?.points)||s.points.length<2||!['observed-forward','confirmed-two-way'].includes(s.direction)||vertices.size+s.points.length>maxNodes)throw new RangeError('valid bounded recorded segment and direction required');
     if(s.edgeMetadata!==undefined&&(!Array.isArray(s.edgeMetadata)||s.edgeMetadata.length!==s.points.length-1))throw new RangeError('metadata must be edge-index aligned');
     const ids=s.points.map((raw,pi)=>{const id=knownNodeId(t.id,si,pi);vertices.set(id,{id,point:coordinate(raw),trackId:t.id,segmentIndex:si,pointIndex:pi});parent.set(id,id);return id;});
     const forward=[];
     for(let pi=1;pi<ids.length;pi++){
       const a=vertices.get(ids[pi-1]).point,b=vertices.get(ids[pi]).point,m=length(a,b);
       if(m>maxEdgeMeters)throw new RangeError('GPS sampling gap exceeds permitted known-road edge; retain a segment break');
       if(m<0.001&&a[2]!==null&&b[2]!==null&&Math.abs(a[2]-b[2])>maxJunctionElevationGapMeters)throw new RangeError('vertical-only GPS discontinuity');
       const id=knownNodeId(t.id,si,pi-1)+'#edge';
       const e={id,from:ids[pi-1],to:ids[pi],a,b,distanceMeters:m,physicalKey:physicalKey(a,b),trackId:t.id,segmentIndex:si,edgeIndex:pi-1,twoWay:s.direction==='confirmed-two-way',...metadata(s.edgeMetadata?.[pi-1])};
       edges.set(id,e);forward.push(id);
     }
     if(s.closureConfirmed===true){assertShared([ids[0],ids.at(-1)]);join([ids[0],ids.at(-1)]);}
     segmentRecords.push({start:ids[0],end:ids.at(-1),forward,twoWay:s.direction==='confirmed-two-way'});
   }
 }
 const junctionIds=new Set();
 for(const j of junctions){
   if(!idOk(j?.id)||junctionIds.has(j.id)||j.confirmed!==true||!Array.isArray(j.members)||j.members.length<2||j.members.length>1000)throw new RangeError('explicit confirmed shared junction required');
   junctionIds.add(j.id);
   const ids=j.members.map(m=>knownNodeId(m.trackId,m.segmentIndex,m.pointIndex));
   if(new Set(ids).size!==ids.length)throw new RangeError('duplicate junction member');
   assertShared(ids);join(ids);
 }
 // Check transitive unions cannot hide grade differences through unknown-altitude intermediate records.
 const groups=new Map();
 for(const id of vertices.keys()){const root=find(id);if(!groups.has(root))groups.set(root,[]);groups.get(root).push(id);}
 for(const ids of groups.values())if(ids.length>1)assertShared(ids);
 const canonical=new Map([...vertices.keys()].map(id=>[id,find(id)])),adjacency=new Map([...groups.keys()].map(id=>[id,[]]));
 function arc(e,reverse){return {edge:e,reverse,from:canonical.get(reverse?e.to:e.from),to:canonical.get(reverse?e.from:e.to)};}
 for(const e of edges.values()){
   adjacency.get(canonical.get(e.from)).push(arc(e,false));
   if(e.twoWay)adjacency.get(canonical.get(e.to)).push(arc(e,true));
 }
 const publicGraph=Object.freeze({kind:'owner-original-known-road-graph-v1',nodeCount:groups.size,sourceVertexCount:vertices.size,sourceEdgeCount:edges.size,trackCount:tracks.length,junctionCount:junctions.length,newRoadMeters:0});
 privateGraphs.set(publicGraph,{vertices,edges,trackMap,canonical,adjacency,arc});return publicGraph;
}
const internal=g=>{const x=privateGraphs.get(g);if(!x)throw new TypeError('compiled local known-road graph required');return x;};
function optionsOf(raw={}){
 const x={avoidFerries:false,surfacePreference:'any',allowUnknown:false,...raw};
 if(typeof x.avoidFerries!=='boolean'||typeof x.allowUnknown!=='boolean'||!['any','paved','unpaved'].includes(x.surfacePreference))throw new RangeError('invalid route constraints');
 return x;
}
function edgeAccepted(e,o){
 if(o.avoidFerries&&(e.ferry===true||(e.ferry===null&&!o.allowUnknown)))return false;
 if(o.surfacePreference!=='any'&&(e.surface!==o.surfacePreference&&(e.surface!=='unknown'||!o.allowUnknown)))return false;
 return true;
}
class Heap{
 constructor(){this.a=[];}
 push(node,cost){const a=this.a;let i=a.length;a.push({node,cost});while(i>0){const p=(i-1)>>1;if(a[p].cost<=cost)break;a[i]=a[p];i=p;a[i]={node,cost};}}
 pop(){const a=this.a;if(!a.length)return null;const top=a[0],last=a.pop();if(a.length){let i=0;a[0]=last;while(true){let k=i*2+1;if(k>=a.length)break;if(k+1<a.length&&a[k+1].cost<a[k].cost)k++;if(a[k].cost>=last.cost)break;a[i]=a[k];i=k;a[i]=last;}}return top;}
}
function shortest(g,start,end,o,banned=new Set()){
 if(!g.adjacency.has(start)||!g.adjacency.has(end))return null;
 if(start===end)return [];
 const dist=new Map([[start,0]]),previous=new Map(),heap=new Heap();heap.push(start,0);
 let cur;
 while((cur=heap.pop())){
   if(cur.cost!==dist.get(cur.node))continue;
   if(cur.node===end)break;
   for(const a of g.adjacency.get(cur.node)){
     if(a.from===a.to||banned.has(a.edge.physicalKey)||!edgeAccepted(a.edge,o))continue;
     // Small positive tie cost prevents zero-length GPS dwells creating loops.
     const next=cur.cost+Math.max(a.edge.distanceMeters,0.0001);
     if(next<(dist.get(a.to)??Infinity)){dist.set(a.to,next);previous.set(a.to,a);heap.push(a.to,next);}
   }
 }
 if(!dist.has(end))return null;
 const arcs=[];let x=end;
 while(x!==start){const a=previous.get(x);if(!a)return null;arcs.push(a);x=a.from;}
 return arcs.reverse();
}
function summarize(g,arcs,{startNode,endNode}={}){
 if(!arcs.length)return errorResult('no-known-route','No recorded road edge selected');
 const coordinates=[],sourceEdges=[];let distanceMeters=0,ascentMeters=0,ascentKnown=true,paved=0,unpaved=0,unknown=0,hasFerries=false,ferryUnknown=false,previous=null,junctionElevationUnknownCount=0;
 for(const a of arcs){
   const e=a.edge,p=a.reverse?e.b:e.a,q=a.reverse?e.a:e.b;
   if(previous!==null&&previous!==a.from)throw new Error('noncontiguous known edges');
   previous=a.to;
   if(!coordinates.length)coordinates.push(p.slice());
   else if(!exactXY(coordinates.at(-1),p))throw new Error('known route would require fabricated connector');
   else if(coordinates.at(-1)[2]!==p[2]){coordinates.at(-1)[2]=null;ascentKnown=false;junctionElevationUnknownCount++;}
   coordinates.push(q.slice());
   distanceMeters+=e.distanceMeters;
   if(p[2]===null||q[2]===null)ascentKnown=false;else ascentMeters+=Math.max(0,q[2]-p[2]);
   if(e.surface==='paved')paved+=e.distanceMeters;else if(e.surface==='unpaved')unpaved+=e.distanceMeters;else unknown+=e.distanceMeters;
   if(e.ferry===true)hasFerries=true;else if(e.ferry===null)ferryUnknown=true;
   sourceEdges.push({trackId:e.trackId,segmentIndex:e.segmentIndex,edgeIndex:e.edgeIndex,reverse:a.reverse,surface:e.surface,ferry:e.ferry,metadataProvenance:e.metadataProvenance,originalStart:p.slice(),originalEnd:q.slice()});
 }
 if(distanceMeters<0.01)return errorResult('no-known-route','Recorded path has no meaningful length');
 if(arcs[0].from===arcs.at(-1).to&&coordinates[0][2]!==coordinates.at(-1)[2]){coordinates[0][2]=null;coordinates.at(-1)[2]=null;ascentKnown=false;junctionElevationUnknownCount++;}
 // At a shared junction, differing source elevations are null in merged output and preserved exactly in source edges, not averaged or interpolated.
 return {status:'known-route',kind:'recorded-gps-geometry',verification:unknown>0||ferryUnknown?'unknown-metadata':'recorded-metadata',
   currentAccessVerified:false,coordinates,sourceEdges,distanceMeters,ascentMeters:ascentKnown?ascentMeters:null,elevationKind:ascentKnown?'raw-gps-estimate':'missing-elevation',
   junctionElevationUnknownCount,closed:arcs[0].from===arcs.at(-1).to,startNodeId:startNode??arcs[0].from,endNodeId:endNode??arcs.at(-1).to,
   surface:{pavedPct:paved/distanceMeters*100,unpavedPct:unpaved/distanceMeters*100,unknownPct:unknown/distanceMeters*100},
   hasFerries:hasFerries?true:ferryUnknown?null:false,newRoadMeters:0,recordedRoadMeters:distanceMeters,sourceTrackIds:[...new Set(sourceEdges.map(e=>e.trackId))]};
}
export function routeKnownPath(graph,startNodeId,endNodeId,raw={}){
 const g=internal(graph),o=optionsOf(raw),vias=raw.viaNodeIds??[];
 if(!Array.isArray(vias)||vias.length>100)throw new RangeError('bounded explicit waypoint references required');
 const ids=[startNodeId,...vias,endNodeId];
 if(ids.some(id=>typeof id!=='string'||!g.canonical.has(id)))return errorResult('unknown-node','Explicit known-road vertex selection required');
 const nodes=ids.map(id=>g.canonical.get(id)),arcs=[];
 for(let i=1;i<nodes.length;i++){const part=shortest(g,nodes[i-1],nodes[i],o);if(!part)return errorResult('no-known-route','No connected recorded road satisfying constraints');arcs.push(...part);}
 return summarize(g,arcs,{startNode:startNodeId,endNode:endNodeId});
}
function repeatArcs(g,trackId,reverse,o){
 const segments=g.trackMap.get(trackId);
 if(!segments)return {error:'unknown-track'};
 if(reverse&&segments.some(s=>!s.twoWay))return {error:'reverse-unconfirmed'};
 const ordered=reverse?segments.slice().reverse():segments,arcs=[];
 for(const s of ordered){
   const ids=reverse?s.forward.slice().reverse():s.forward;
   const part=ids.map(id=>g.arc(g.edges.get(id),reverse));
   if(part.some(a=>!edgeAccepted(a.edge,o)))return {error:'constraints-unmet'};
   if(arcs.length&&arcs.at(-1).to!==part[0].from)return {error:'discontinuous-track'};
   arcs.push(...part);
 }
 return {arcs};
}
export function repeatKnownTrack(graph,trackId,{reverse=false,...raw}={}){
 const g=internal(graph);if(typeof reverse!=='boolean')throw new RangeError('explicit reverse boolean required');
 const r=repeatArcs(g,trackId,reverse,optionsOf(raw));
 return r.error?errorResult(r.error,'Recorded original route cannot be repeated continuously with these constraints'):summarize(g,r.arcs);
}
/** Keep each source itinerary, connecting them only with existing recorded graph paths when required. */
export function combineKnownRoutes(graph,selection,raw={}){
 const g=internal(graph),o=optionsOf(raw);
 if(!Array.isArray(selection)||selection.length<2||selection.length>20)throw new RangeError('at least two bounded track references required');
 const arcs=[];
 for(const s of selection){
   if(s.reverse!==undefined&&typeof s.reverse!=='boolean')throw new RangeError('explicit reverse boolean required');
   const p=repeatArcs(g,s.trackId,s.reverse===true,o);
   if(p.error)return errorResult(p.error,'Recorded component cannot be combined');
   if(arcs.length&&arcs.at(-1).to!==p.arcs[0].from){
     const connector=shortest(g,arcs.at(-1).to,p.arcs[0].from,o);
     if(!connector)return errorResult('no-known-route','No recorded-road connection between prior itineraries');
     arcs.push(...connector);
   }
   arcs.push(...p.arcs);
 }
 return summarize(g,arcs);
}
/** ECEF chord overlap test with a 3m tolerance, avoiding inference of any new junction.
 * Dense sampling into spatial bins only selects candidate pairs, then checks parallel projected overlap.
 * Helps reject differently sampled duplicate pavement; still a geometry screening, not proof of legal/current road access. */
const xyz=p=>{const phi=p[1]*R,lam=p[0]*R,c=Math.cos(phi);return [EARTH*c*Math.cos(lam),EARTH*c*Math.sin(lam),EARTH*Math.sin(phi)];};
const sub=(a,b)=>a.map((v,i)=>v-b[i]);const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);const norm=a=>Math.sqrt(dot(a,a));
function projectedOverlap(a,b){
 const va=sub(a.q,a.p),vb=sub(b.q,b.p),la=norm(va),lb=norm(vb);
 if(la<0.01||lb<0.01)return 0;
 const u=va.map(v=>v/la),v=vb.map(v=>v/lb);
 // Roads meeting at ordinary angles are not duplicate edges.
 if(Math.abs(dot(u,v))<Math.cos(8*R))return 0;
 const x=dot(sub(b.p,a.p),u),y=dot(sub(b.q,a.p),u);
 const left=Math.max(0,Math.min(x,y)),right=Math.min(la,Math.max(x,y));
 if(right-left<=0)return 0;
 const direction=y-x;
 function lateralAt(t){
   const f=(t-x)/direction;
   const bb=b.p.map((p,i)=>p+(b.q[i]-p)*f),aa=a.p.map((p,i)=>p+u[i]*t);
   return norm(sub(aa,bb));
 }
 // Require both near ends of overlap to remain within corridor; no mere crossing.
 if(Math.max(lateralAt(left),lateralAt(right))>3)return 0;
 return right-left;
}
function selfOverlap(arcs){
 const cell=40,bins=new Map(),previous=[];let total=0,checks=0;
 function samples(e){
   const p=xyz(e.a),q=xyz(e.b),d=norm(sub(q,p)),n=Math.max(1,Math.ceil(d/20)),keys=new Set();
   for(let i=0;i<=n;i++)keys.add(p.map((v,j)=>Math.floor((v+(q[j]-v)*i/n)/cell)).join(','));
   return {p,q,keys};
 }
 for(const a of arcs){
   const b=samples(a.edge),matches=new Set();
   for(const key of b.keys){
     const [x,y,z]=key.split(',').map(Number);
     for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++)for(let dz=-1;dz<=1;dz++)for(const ix of bins.get([x+dx,y+dy,z+dz].join(','))??[])matches.add(ix);
   }
   for(const ix of matches){if(++checks>1000000)return true;total+=projectedOverlap(previous[ix],b);if(total>=5)return true;}
   const index=previous.length;previous.push(b);
   for(const key of b.keys){if(!bins.has(key))bins.set(key,[]);bins.get(key).push(index);}
 }
 return false;
}
/** Propose exact existing vertex IDs, not geographic interpolated/snapped waypoints. Bounded and non-exhaustive. */
export function suggestKnownLoopViaNodes(graph,{startNodeId,targetKm,limit=24}={}){
 const g=internal(graph);
 if(!g.canonical.has(startNodeId)||!finite(targetKm,0.1,1000)||!Number.isInteger(limit)||!finite(limit,1,50))throw new RangeError('known start and target required');
 const root=g.canonical.get(startNodeId),start=g.vertices.get(startNodeId).point,seen=new Set(),buckets=Array.from({length:12},()=>[]);
 for(const v of g.vertices.values()){
   const id=g.canonical.get(v.id);if(id===root||seen.has(id))continue;seen.add(id);
   const d=length(start,v.point)/1000;if(d<=0.01||d>targetKm*.55)continue;
   const la=start[1]*R,lb=v.point[1]*R,dl=(v.point[0]-start[0])*R;
   const br=(Math.atan2(Math.sin(dl)*Math.cos(lb),Math.cos(la)*Math.sin(lb)-Math.sin(la)*Math.cos(lb)*Math.cos(dl))/R+360)%360;
   const bucket=buckets[Math.floor(br/30)%12],item={nodeId:v.id,score:Math.abs(d-targetKm*.34)};
   bucket.push(item);bucket.sort((a,b)=>a.score-b.score||a.nodeId.localeCompare(b.nodeId));if(bucket.length>Math.ceil(limit/12)+1)bucket.pop();
 }
 return buckets.flat().sort((a,b)=>a.score-b.score).slice(0,limit).map(x=>x.nodeId);
}
/** Candidate loops via existing selected nodes. Return edge paths disjoint in exact horizontal edge identity.
 * No inferred alternate road; bounded search is not exhaustive and differently sampled duplicates are not proof of distinct pavement. */
export function findKnownLoops(graph,{startNodeId,viaNodeIds,targetKm,tolerancePct=10,maxResults=10,...raw}={}){
 const g=internal(graph),o=optionsOf(raw);
 if(typeof startNodeId!=='string'||!g.canonical.has(startNodeId)||!finite(targetKm,0.1,1000)||!finite(tolerancePct,0,50)||!Number.isInteger(maxResults)||!finite(maxResults,1,50))throw new RangeError('explicit known start and bounded target required');
 if(viaNodeIds===undefined)viaNodeIds=suggestKnownLoopViaNodes(graph,{startNodeId,targetKm});
 if(!Array.isArray(viaNodeIds)||viaNodeIds.length>100)throw new RangeError('bounded known via nodes required');
 const start=g.canonical.get(startNodeId),results=[],fingerprints=new Set();
 for(const id of [...new Set(viaNodeIds)]){
   if(typeof id!=='string'||!g.canonical.has(id))continue;
   const via=g.canonical.get(id);if(via===start)continue;
   const outbound=shortest(g,start,via,o),back=outbound&&shortest(g,via,start,o,new Set(outbound.map(a=>a.edge.physicalKey)));
   if(!outbound?.length||!back?.length)continue;
   const arcs=[...outbound,...back],nonzero=arcs.filter(a=>a.edge.distanceMeters>0.001).map(a=>a.edge.physicalKey);
   const approximateDistance=arcs.reduce((sum,a)=>sum+a.edge.distanceMeters,0);
   if(Math.abs(approximateDistance/1000-targetKm)>targetKm*tolerancePct/100)continue;
   if(new Set(nonzero).size!==nonzero.length)continue;
   const fingerprint=nonzero.slice().sort().join('!');
   if(fingerprints.has(fingerprint)||selfOverlap(arcs))continue;
   const r=summarize(g,arcs,{startNode:startNodeId,endNode:startNodeId});
   if(r.status!=='known-route'||!r.closed||Math.abs(r.distanceMeters/1000-targetKm)>targetKm*tolerancePct/100)continue;
   fingerprints.add(fingerprint);results.push({...r,loopKind:'recorded-edge-disjoint',physicalOverlapVerification:'exact-and-3m-horizontal-overlap-screening',viaNodeId:id});
 }
 return results.sort((a,b)=>Math.abs(a.distanceMeters/1000-targetKm)-Math.abs(b.distanceMeters/1000-targetKm)).slice(0,maxResults);
}
/** Search within exact recorded vertices only; UI must ask owner to select a result. Not a snap or connection. */
export function findNearestKnownNodes(graph,position,{maxDistanceMeters=200,limit=10}={}){
 const g=internal(graph),target=coordinate(position);
 if(!finite(maxDistanceMeters,0,5000)||!Number.isInteger(limit)||!finite(limit,1,100))throw new RangeError('bounded nearest-vertex search required');
 const seen=new Set(),rows=[];
 for(const v of g.vertices.values()){
   const canonical=g.canonical.get(v.id);if(seen.has(canonical))continue;seen.add(canonical);
   const m=length(target,v.point);if(m<=maxDistanceMeters)rows.push({nodeId:v.id,distanceMeters:m,coordinate:v.point.slice(),trackId:v.trackId,segmentIndex:v.segmentIndex,pointIndex:v.pointIndex});
 }
 return rows.sort((a,b)=>a.distanceMeters-b.distanceMeters||a.nodeId.localeCompare(b.nodeId)).slice(0,limit);
}

/** Bridge to tile 4 comparison data. Recorded GPS is not current legal/access verification.
 * No external forecast, no new tiles inferred, no fit/strava activity metrics leaked.
 */
export function knownRouteToCreatorCandidate(route,{id,title='Bekende GPS-route',speedKmh=25}={}){
 if(route?.status!=='known-route'||route.kind!=='recorded-gps-geometry'||route.newRoadMeters!==0||!idOk(id)||!idOk(title)||!finite(speedKmh,1,100)||!finite(route.distanceMeters,0.01,2000000))throw new RangeError('valid known-route candidate required');
 return {id,title,sourceKind:'owner-original-known-road',roadVerified:null,currentAccessVerified:false,closed:route.closed,
  actualDistanceKm:route.distanceMeters/1000,durationSeconds:route.distanceMeters/(speedKmh/3.6),actualAscentMeters:route.ascentMeters,
  elevationKind:route.elevationKind,hasFerries:route.hasFerries,surface:{...route.surface},turnaroundVerified:null,
  windFirstHalfHeadwindKmh:null,windSecondHalfHeadwindKmh:null,windAverageCrosswindKmh:null,newTiles:null,newRoadMeters:0,
  verification:route.verification,plannedOnly:true,sourceTrackIds:route.sourceTrackIds.slice()};
}

/** Tile 4 adapter entry point for genuine local recorded route planning.
 * Geographic input in intent is display context only. Explicit known-node selection proves a graph position;
 * neither nearest-point snapping nor unknown-road creation occurs. Every output remains a planned known GPS route.
 */
export function planOfflineKnownRoutes(graph,{intent,priorAction='repeat',startNodeId=null,endNodeId=null,viaNodeIds=[],turnaroundNodeId=null,reverseTrackIds=[],includeUnknownMetadata=false,discoverNew=false,maxResults=6}={}){
 const g=internal(graph);
 if(intent?.kind!=='outdoor-route-intent-v1'||!['new','ride','gpx','combine'].includes(intent.source?.kind)||!['repeat','edit','combine'].includes(priorAction)||typeof includeUnknownMetadata!=='boolean'||typeof discoverNew!=='boolean'||!Array.isArray(viaNodeIds)||viaNodeIds.length>100||!Array.isArray(reverseTrackIds)||reverseTrackIds.length>20||!Number.isInteger(maxResults)||!finite(maxResults,1,20))throw new RangeError('validated route intent and explicit known selections required');
 const f=intent.filters;
 if(!f||!finite(f.averageSpeedKmh,1,100)||typeof f.avoidFerries!=='boolean'||!['paved','any','unpaved'].includes(f.surfacePreference))throw new RangeError('valid route creator constraints required');
 const unavailableFeatures=['current-road-access','new-unridden-road','live-route-weather','provider-road-surface-verification','new-explored-tiles'];
 if(f.windStrategy!=='no_preference'&&f.windStrategy!=='custom')unavailableFeatures.push('wind-strategy-verification');
 if(f.maximizeElevation)unavailableFeatures.push('verified-elevation-optimization');
 if(f.shape!=='loop'||f.bendingOutbound||f.bendingInbound||f.randomnessOutbound||f.randomnessInbound)unavailableFeatures.push('artistic-shape-generation-on-new-roads');
 const controls={avoidFerries:f.avoidFerries,allowUnknown:includeUnknownMetadata,
   // Pure graph strict surface filter is optional; the route creator later checks actual percentage, not silently forces 100%.
   surfacePreference:'any'};
 const selected=intent.source.references??[];
 if(selected.some(s=>s.source!=='owner-original-file'||s.permission!==true||s.world!=='outdoor'||!g.trackMap.has(s.id)))return {status:'original-source-unavailable',routes:[],candidates:[],unavailableFeatures};
 const reverseSet=new Set(reverseTrackIds);
 if(reverseSet.size!==reverseTrackIds.length||[...reverseSet].some(id=>!selected.some(s=>s.id===id)))throw new RangeError('reverse selection must name original selected track');
 const positionMatches=(id,point)=>typeof id==='string'&&g.vertices.has(id)&&Array.isArray(point)&&exactXY(g.vertices.get(id).point,point);
 const paths=[];let failure=null;
 const edit=priorAction==='edit'||(intent.source.kind==='new'&&endNodeId!==null);
 if(edit){
   // Editing from supplied start coordinate without explicit vertex selection is forbidden.
   if(!positionMatches(startNodeId,intent.start)||typeof endNodeId!=='string')failure='explicit-known-node-selection-required';
   else paths.push(routeKnownPath(graph,startNodeId,endNodeId,{...controls,viaNodeIds}));
 }else if(intent.source.kind==='combine'||priorAction==='combine'){
   if(selected.length<2)failure='select-two-original-routes';
   else paths.push(combineKnownRoutes(graph,selected.map(s=>({trackId:s.id,reverse:reverseSet.has(s.id)})),controls));
 }else if(intent.source.kind==='ride'||intent.source.kind==='gpx'){
   if(selected.length!==1)failure='select-original-route';
   else paths.push(repeatKnownTrack(graph,selected[0].id,{...controls,reverse:reverseSet.has(selected[0].id)}));
 }else if(f.windStrategy==='custom'){
   if(!positionMatches(startNodeId,intent.start)||!positionMatches(turnaroundNodeId,intent.turnaround))failure='explicit-known-node-selection-required';
   else {
     const out=routeKnownPath(graph,startNodeId,startNodeId,{...controls,viaNodeIds:[turnaroundNodeId]});
     // This is explicitly an out-and-back via selected known turnaround, not an edge-disjoint loop.
     paths.push({...out,loopKind:out.status==='known-route'?'known-round-via-turnaround':undefined});
   }
 }else{
   if(!positionMatches(startNodeId,intent.start))failure='explicit-known-node-selection-required';
   else if(!finite(f.distanceKm,.1,1000))failure='distance-required';
   else paths.push(...findKnownLoops(graph,{...controls,startNodeId,viaNodeIds:viaNodeIds.length?viaNodeIds:undefined,targetKm:f.distanceKm,tolerancePct:f.distanceTolerancePct,maxResults}));
 }
 const routes=paths.filter(p=>p.status==='known-route').slice(0,maxResults);
 const candidates=routes.map((r,i)=>knownRouteToCreatorCandidate(r,{id:'known-plan-'+(i+1),speedKmh:f.averageSpeedKmh,title:'Bekende GPS-route '+(i+1)}));
 if(discoverNew)unavailableFeatures.push('requested-unknown-roads-unavailable-offline');
 return {status:routes.length?'known-planning-unverified-current-access':failure??paths[0]?.status??'no-known-route',routes,candidates,unavailableFeatures,locationRequests:0,plannedOnly:true,newRoadMeters:0};
}
