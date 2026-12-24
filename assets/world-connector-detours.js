// Planimetric alternatives for synthetic links. All coordinates here are
// rendered world metres; the route graph endpoints, distance and GPX profile
// remain the authored ones. Nothing rewrites a recorded GPX road or adds an exit.
import { createPolylineSampler } from './world-scenery.js?v=7';
import { smoothRoutePolyline, routePolylineLength } from './world-route-geometry.js?v=15';

const ROAD_WIDTH = 7;
const CELL = 18;
const SAMPLE_STEP = 1.8;
const END_POCKET = 10;
const clamp = (x,lo=0,hi=1) => Math.min(hi,Math.max(lo,x));
const distance = (a,b) => Math.hypot(a[0]-b[0],a[1]-b[1]);
const smooth = x => { x=clamp(x);return x*x*(3-2*x); };

const TARGETS = Object.freeze([
  { id:'tuesday-flanders-close', termini:['start','end'], terminalReach:124, body:true },
  { id:'tuesday-border-close', termini:['start','end'], terminalReach:145, body:true },
  { id:'leuven-city-close', termini:[], terminalReach:0, localLoop:true }
]);

function stationFrame(sample, ratio, length) {
  const jump=2/Math.max(length,4);
  const a=sample(clamp(ratio-jump)),b=sample(clamp(ratio+jump)),p=sample(ratio);
  const x=b[0]-a[0], z=b[1]-a[1], n=Math.hypot(x,z)||1;
  return { p, rx:-z/n, rz:x/n };
}

function obstacleIndex(segments,subject) {
  const bins=new Map(), key=(x,z)=>`${x}:${z}`;
  function add(a,b,id,from,to){
    const dx=b[0]-a[0], dz=b[1]-a[1], ll=dx*dx+dz*dz;
    if(ll<1e-10)return;
    const record={a,dx,dz,ll,id,from,to};
    for(let x=Math.floor(Math.min(a[0],b[0])/CELL);x<=Math.floor(Math.max(a[0],b[0])/CELL);x++)
      for(let z=Math.floor(Math.min(a[1],b[1])/CELL);z<=Math.floor(Math.max(a[1],b[1])/CELL);z++){
        const k=key(x,z);if(!bins.has(k))bins.set(k,[]);bins.get(k).push(record);
      }
  }
  for(const segment of segments){
    if(segment===subject||segment.logicalOnly||segment.kind==='sand')continue;
    const base=segment.sharedRoad, length=routePolylineLength(segment.mapPoints);
    const sample=base ? r=>{const p=base.sample(r);return [p.x,p.z];} : createPolylineSampler(segment.mapPoints);
    for(const {from,to} of base?.pavementRanges(0,1)??[{from:0,to:1}]){
      let a=sample(from);
      const n=Math.max(1,Math.ceil((to-from)*length/3));
      for(let i=1;i<=n;i++){
        const b=sample(from+(to-from)*i/n);add(a,b,segment.id,segment.from,segment.to);a=b;
      }
    }
  }
  return (p,nodeId=null)=>{
    let best=ROAD_WIDTH+1, owner=null;
    for(let x=Math.floor((p[0]-best)/CELL);x<=Math.floor((p[0]+best)/CELL);x++)
      for(let z=Math.floor((p[1]-best)/CELL);z<=Math.floor((p[1]+best)/CELL);z++)
        for(const e of bins.get(key(x,z))||[]){
          if(nodeId!==null&&(e.from===nodeId||e.to===nodeId))continue;
          const vx=p[0]-e.a[0], vz=p[1]-e.a[1], t=clamp((vx*e.dx+vz*e.dz)/e.ll);
          const d=Math.hypot(vx-e.dx*t,vz-e.dz*t);
          if(d<best){best=d;owner=e.id;}
        }
    return {distance:best,id:owner};
  };
}

function score(points,subject,clearance,area=null){
  const first=points[0],last=points.at(-1), length=routePolylineLength(points), n=Math.ceil(length/SAMPLE_STEP);
  const sample=createPolylineSampler(points);
  let cost=0,peak=0,blocked=0,minimum=ROAD_WIDTH, owners=new Map();
  for(let i=0;i<=n;i++){
    const m=i/n*length, p=sample(i/n);
    if(area==='start'&&m>265)break;
    if(area==='end'&&m<length-265)continue;
    const atStart=distance(p,first)<END_POCKET, atEnd=distance(p,last)<END_POCKET;
    const obstacle=clearance(p,atStart?subject.from:atEnd?subject.to:null);
    if(obstacle.distance<ROAD_WIDTH){
      const overlap=ROAD_WIDTH-obstacle.distance;
      cost+=overlap*overlap+(overlap>.6?2:0);peak=Math.max(peak,overlap);blocked++;minimum=Math.min(minimum,obstacle.distance);
      owners.set(obstacle.id,(owners.get(obstacle.id)??0)+1);
    }
  }
  return {cost,peak,blocked,minimum,owners:Object.fromEntries(owners)};
}

function smoothPart(points,from,to,offsetAt){
  const length=routePolylineLength(points), sample=createPolylineSampler(points);
  const controls=[], before=[], after=[];
  let station=0;
  for(let i=0;i<points.length;i++){
    if(i)station+=distance(points[i-1],points[i]);
    if(station<from-.00001)before.push(points[i]);
    if(station>to+.00001)after.push(points[i]);
  }
  const span=to-from,n=Math.max(4,Math.ceil(span/5));
  const pad=4, begin=Math.max(0,from-pad),end=Math.min(length,to+pad);
  const add=m=>{
    const {p,rx,rz}=stationFrame(sample,m/length,length);
    const d=m>=from&&m<=to?offsetAt((m-from)/span):0;
    controls.push([p[0]+rx*d,p[1]+rz*d]);
  };
  if(begin<from)add(begin);
  for(let i=0;i<=n;i++)add(from+span*i/n);
  if(end>to)add(end);
  let rounded=smoothRoutePolyline(controls,{maxPointSpacingMeters:3});
  // Exterior points are never resmoothed. Include the unchanged padding
  // controls when fitting a tangent but drop them from the replacement.
  if(begin<from){
    const first=rounded.findIndex(p=>distance(p,controls[1])<.00001);
    if(first<0)return points;
    rounded=rounded.slice(first);
  }
  if(end>to){
    const last=rounded.findIndex(p=>distance(p,controls.at(-2))<.00001);
    if(last<0)return points;
    rounded=rounded.slice(0,last+1);
  }
  const joined=before.concat(rounded,after);
  joined[0]=points[0];joined[joined.length-1]=points.at(-1);
  return joined;
}

function terminalTrials(points,subject,side,reach,clearance){
  const length=routePolylineLength(points);
  const maxReach=Math.min(reach,length*.42);
  if(maxReach<24)return points;
  let best=points, before=score(points,subject,clearance,side), value=before.cost;
  for(const span of [maxReach*.52,maxReach*.75,maxReach])for(const amount of [-30,-24,-18,-12,-7,7,12,18,24,30])for(const flare of [.72,1.08]){
    const from=side==='start'?0:length-span,to=side==='start'?span:length;
    const candidate=smoothPart(points,from,to,f=>{
      const t=side==='start'?f:1-f;
      // The first derivative defines the physical split heading. Release
      // gradually into the unchanged rural route and never change either node.
      return amount*Math.pow(t,flare)*Math.pow(1-t,2.4)*7.5;
    });
    const data=score(candidate,subject,clearance,side);
    const extraLength=routePolylineLength(candidate)-length;
    const ranking=data.cost+Math.abs(extraLength)*.014+Math.abs(amount)*.006;
    if(ranking+1e-6<value){value=ranking;best=candidate;}
  }
  return best;
}

function bodyTrials(points,subject,clearance,small=false){
  const length=routePolylineLength(points);
  let before=score(points,subject,clearance), beforeScore=before.cost, best=points;
  if(small){
    for(const amount of [-64,-46,-34,-25,-17,17,25,34,46,64]){
      const candidate=smoothPart(points,0,length,t=>amount*Math.sin(Math.PI*t));
      const extra=routePolylineLength(candidate)-length;
      if(extra/length>.20)continue;
      const data=score(candidate,subject,clearance);
      const value=data.cost+Math.abs(extra)*.012;
      if(value<beforeScore){beforeScore=value;best=candidate;}
    }
    return best;
  }
  const pad=Math.min(145,length*.18);
  for(const amplitude of [20,-20,32,-32,45,-45]){
    const candidate=smoothPart(points,pad,length-pad,t=>amplitude*Math.sin(Math.PI*t)**2*Math.sin(t*Math.PI*4+.55));
    const data=score(candidate,subject,clearance);
    const extra=routePolylineLength(candidate)-length;
    if(data.cost<=before.cost+.05&&extra/length<.038)return candidate;
  }
  return best;
}

// Pienza and Leuven are both on the same side of the virtual Stelvio
// valley ring. The old shortcut entered and then left that ring, piercing
// an elevated carriageway twice. Route through the gap between the ring
// and the independently authored Borderlands approach instead.
const PIANURA_WAYPOINTS = Object.freeze([
  [11192.45,-1776.79],[11072.45,-1808.79],[10952.45,-1856.79],
  [10840.45,-1888.79],[10816.45,-1880.79],[10784.45,-1848.79],
  [10728.45,-1728.79],[10664.45,-1608.79],[10600.45,-1488.79],
  [10512.45,-1368.79],[10424.45,-1248.79],[10312.45,-1128.79],
  [10192.45,-1008.79],[10072.45,-888.79],[9952.45,-768.79],
  [9832.45,-648.79],[9712.45,-528.79],[9592.45,-408.79],
  [9472.45,-288.79],[9352.45,-168.79],[9232.45,-48.79],
  [9112.45,71.21],[8992.45,191.21],[8872.45,311.21],
  [8752.45,431.21],[8632.45,551.21],[8512.45,671.21],
  [8392.45,791.21],[8272.45,911.21],[8152.45,967.21],
  [8032.45,1015.21],[7912.45,1071.21],[7792.45,1127.21],
  [7672.45,1183.21],[7552.45,1239.21],[7432.45,1295.21],
  [7312.45,1343.21],[7192.45,1399.21],[7120.45,1439.21]
]);
function regionalPienza(points,subject,clearance){
  const first=points[0],last=points.at(-1),length=routePolylineLength(points);
  let best=points, value=score(points,subject,clearance).cost*4;
  // The winds are drawn from pre-measured alternatives. Their centre
  // controls stay fixed beyond the two short, connected junctions.
  for(const [from,to,amplitude,frequency] of [[16,34,-440,2.55],[18,33,500,2.1],[12,35,440,2.85],[14,34,-330,3.75],[14,34,0,1]]){
    const cut=PIANURA_WAYPOINTS.map(([x,z],i)=>{
      if(i<from||i>to)return [x,z];
      const t=(i-from)/(to-from), sway=amplitude*Math.sin(Math.PI*t)**2*Math.sin(t*2*Math.PI*frequency);
      return [x+sway*.72,z+sway*.69];
    });
    const candidate=smoothRoutePolyline([first,...cut,last],{maxPointSpacingMeters:3});
    candidate[0]=first;candidate[candidate.length-1]=last;
    const candidateLength=routePolylineLength(candidate);
    if(candidateLength/subject.lengthMeters<.8||candidateLength/length>1.15)continue;
    const data=score(candidate,subject,clearance);
    if(data.owners['stelvio-valley-return'])continue;
    const ranking=data.cost*4+Math.abs(subject.lengthMeters*.946-candidateLength)*.012;
    if(ranking<value){value=ranking;best=candidate;}
  }
  return best;
}

// The synthetic Borderlands closing link must enter/leave the recorded road
// tangent, not snap through a 75/115 degree corner. Preserve the recorded
// trajectory, its logical station and both exact graph endpoints. These two
// independently measured cubics only replace the connector end approaches.
export function shapeBorderlandsConnectorTermini(points,recorded){
  if(!recorded?.sharedRoad||points.length<2)return points;
  const length=routePolylineLength(points);if(length<600)return points;
  const sample=createPolylineSampler(points),norm=(a,b)=>{const dx=b[0]-a[0],dz=b[1]-a[1],n=Math.hypot(dx,dz)||1;return [dx/n,dz/n];};
  const tangent=r=>norm(sample(clamp(r-2/length)),sample(clamp(r+2/length)));
  const rec=r=>{const p=recorded.sharedRoad.sample(r);return [p.x,p.z];};
  const inT=norm(rec(1-2/recorded.lengthMeters),rec(1)),outT=norm(rec(0),rec(2/recorded.lengthMeters));
  const add=(a,b,f)=>[a[0]+b[0]*f,a[1]+b[1]*f];
  const bez=(a,b,c,d,t)=>[0,1].map(k=>(1-t)**3*a[k]+3*(1-t)**2*t*b[k]+3*(1-t)*t*t*c[k]+t*t*t*d[k]);
  const build=(a,d,ta,td,ha,hb,reach)=>{const b=add(a,ta,ha),c=add(d,td,-hb),n=Math.ceil((reach+ha+hb)/1.2);return Array.from({length:n+1},(_,i)=>bez(a,b,c,d,i/n));};
  const from=65,to=length-230,first=build(points[0],sample(from/length),inT,tangent(from/length),15,60,from),last=build(sample(to/length),points.at(-1),tangent(to/length),outT,60,25,length-to);
  let station=0;const middle=[];for(let i=0;i<points.length;i++){if(i)station+=distance(points[i-1],points[i]);if(station>from+.00001&&station<to-.00001)middle.push(points[i]);}
  const result=first.concat(middle,last);result[0]=points[0];result[result.length-1]=points.at(-1);
  return result;
}

export function applyWorldConnectorDetours(graph){
  const reports=[];
  for(const target of TARGETS){
    const segment=graph?.segments.find(edge=>edge.id===target.id&&edge.kind==='gpx-connector');
    if(!segment||segment.mapPoints.length<2)continue;
    const original=segment.mapPoints, clear=obstacleIndex(graph.segments,segment);
    let points=original;
    const before=score(original,segment,clear);
    if(target.regional)points=regionalPienza(points,segment,clear);
    for(const end of target.termini)points=terminalTrials(points,segment,end,target.terminalReach,clear);
    if(target.body||target.localLoop)points=bodyTrials(points,segment,clear,target.localLoop);
    const after=score(points,segment,clear);
    if(points!==original && after.cost<=before.cost+1e-6)segment.mapPoints=points;
    if(target.id==='tuesday-border-close'){
      const shaped=shapeBorderlandsConnectorTermini(segment.mapPoints,graph.segments.find(e=>e.id==='tuesday-border-route'));
      const check=score(shaped,segment,clear);
      // Reject newly conflicting third-party roads if a later world-map edit
      // changes this junction. The two measured Borderlands contacts are
      // handled separately by the at-grade surface and the verified bridge.
      if(check.cost<=before.cost+1e-6&&Object.keys(check.owners).every(id=>id==='tuesday-border-route'))segment.mapPoints=shaped;
    }
    reports.push({id:segment.id,changed:segment.mapPoints!==original,before,after:segment.mapPoints!==original?score(segment.mapPoints,segment,clear):before,
      originalLength:routePolylineLength(original),drawnLength:routePolylineLength(segment.mapPoints)});
  }
  return reports;
}
