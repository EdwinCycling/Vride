// A physical road can be visited repeatedly by a GPX track. Keep the logical
// itinerary and elevation samples intact; find runs that share one pavement.
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const smoothstep = x => x * x * (3 - 2 * x);

// A recorded replay can repeat a road exactly in X/Z while noisy or shifted
// GPX altitudes disagree. These certificates describe complete recurring
// trajectories, not individual camera positions. Each is rechecked below
// against the current geometry before relaxing the ordinary bridge guard.
const REPLAY_CERTIFICATES = {
  // The late Leuven pass follows the early road in the same direction. 98
  // 1.5m witnesses: 2.16ÔÇô4.79m lateral drift, -0.10ÔÇô0.00m level difference,
  // 15258.01ÔÇô15258.53m station offset. This is only a same-grade pavement
  // certificate: the GPX, logical stations and separate closure are untouched.
  'leuven-city-route': {length:15409,rules:[
    {from:15264,to:15409,phase:15258.25,tolerance:4,direction:1,height:.16,gap:5.5,confidence:5.1,sameLevel:true}
  ]},
  'tuesday-border-route': {length:30240,rules:[
    {from:17590,to:30240,phase:17570,tolerance:65,direction:1,height:14,gap:6,confidence:4.7}
  ]},
  'pienza-route': {length:27563,rules:[
    {from:8280,to:16610,phase:8273,tolerance:56,direction:1,height:12,gap:7,confidence:4.7},
    {id:'pienza-reverse',from:16600,to:24930,phase:24990,tolerance:56,direction:-1,height:19,gap:7,confidence:4.7},
    {requires:'pienza-reverse',from:24955,to:27563,phase:8288,tolerance:32,direction:1,height:7,gap:4.2,confidence:2.2}
  ]}
};
export function sharedRoadOptionsFor(segment) {
  const forward = segment.id==='pienza-route' && segment.forwardAlignment;
  const recorded=forward ? {length:segment.lengthMeters, rules:[{...REPLAY_CERTIFICATES['pienza-route'].rules[0],to:15150}]} : REPLAY_CERTIFICATES[segment.id];
  if(!recorded||segment.lengthMeters!==recorded.length)return {};
  return {calibratedReplays:recorded.rules.map(rule=>({...rule,
    from:rule.from/recorded.length,to:rule.to/recorded.length,
    phase:rule.phase/recorded.length,tolerance:rule.tolerance/recorded.length
  })),
    // The second Pienza pass runs alongside its departure. Welding the
    // clipped corners to two different heights produced vertical needles.
    weldlessRanges: segment.id==='pienza-route' ? [[8210/recorded.length,8360/recorded.length],...(forward?[[15170/recorded.length,15390/recorded.length]]:[])] : segment.id==='tuesday-border-route'?[[17578/recorded.length,17648/recorded.length]]:[],
    closeClipRanges:segment.id==='tuesday-border-route'?[[17578/recorded.length,17648/recorded.length]]:[],
    noLevelSeamRanges:forward?[[15170/recorded.length,15390/recorded.length]]:[],
    // The verified Borderlands replay enters a distinct approach below the
    // owner road. Keep them separated until their elevations agree, then
    // merge at grade. No change to measured GPX/trainer elevation samples.
    smoothSeamWindows:segment.id==='tuesday-border-route'?[[17578/recorded.length,17648/recorded.length]]:[],
    entryTransitionMeters:segment.id==='tuesday-border-route'?52:24,
    lateralSeamWindows:segment.id==='tuesday-border-route'?[[17578/recorded.length,17599/recorded.length,17618/recorded.length,17648/recorded.length,7.5,17624/recorded.length]]:[]
  };
}

export function createSharedRoadCorridor(points, heightAt, {
  sampleStep = 3, maxSeparation = 7.5, maxHeightDifference = 3,
  minParallelRun = 84, minRevisitDistance = 150, transitionMeters = 24, calibratedReplays = [], weldlessRanges = [], noLevelSeamRanges = [], smoothSeamWindows = [], closeClipRanges = [], entryTransitionMeters = transitionMeters, lateralSeamWindows = []
} = {}) {
  const edges = [], buckets = new Map(), cellSize = 12;
  const key = (x, z) => `${x}:${z}`;
  let length = 0;
  for (let i = 1; i < points.length; i++) {
    const [x,z] = points[i-1], [xx,zz] = points[i];
    const l = Math.hypot(xx-x, zz-z);
    if (l < 1e-8) continue;
    const edge = {x,z,xx,zz,l,d:length,tx:(xx-x)/l,tz:(zz-z)/l};
    edges.push(edge);
    length += l;
    for (let ix = Math.floor(Math.min(x,xx)/cellSize); ix <= Math.floor(Math.max(x,xx)/cellSize); ix++) {
      for (let iz = Math.floor(Math.min(z,zz)/cellSize); iz <= Math.floor(Math.max(z,zz)/cellSize); iz++) {
        const k = key(ix,iz);
        if (!buckets.has(k)) buckets.set(k,[]);
        buckets.get(k).push(edge);
      }
    }
  }
  if (!(length > 0)) throw new TypeError('Road corridor requires a nonzero polyline');
  function pointAt(d) {
    d = clamp(d, 0, length);
    let lo = 0, hi = edges.length - 1;
    while (lo < hi) {
      const i = (lo + hi) >> 1;
      if (edges[i].d + edges[i].l < d) lo = i + 1; else hi = i;
    }
    const edge = edges[lo], ds = d-edge.d;
    return {x:edge.x+edge.tx*ds,z:edge.z+edge.tz*ds,tx:edge.tx,tz:edge.tz,y:heightAt(d/length)};
  }
  const verifiedReplays=[];
  for(const rule of calibratedReplays){
    if(rule.requires&&!verifiedReplays.some(candidate=>candidate.id===rule.requires))continue;
    const witnesses=Math.max(15,Math.ceil((rule.to-rule.from)*length/90));
    let good=0,minBias=Infinity,maxBias=-Infinity;
    for(let i=0;i<witnesses;i++){
      const d=(rule.from+(i+.5)*(rule.to-rule.from)/witnesses)*length, point=pointAt(d);
      const expected=rule.direction*(d-rule.phase*length), tolerance=rule.tolerance*length;
      let minGap=rule.confidence, match;
      for(let owner=Math.max(0,expected-tolerance);owner<=Math.min(length,expected+tolerance);owner+=1.5){
        if(d-owner<minRevisitDistance)continue;
        const earlier=pointAt(owner), gap=Math.hypot(point.x-earlier.x,point.z-earlier.z);
        if(gap>=minGap||(point.tx*earlier.tx+point.tz*earlier.tz)*rule.direction<.94)continue;
        const bias=point.y-earlier.y;
        if(Math.abs(bias)>rule.height)continue;
        minGap=gap;match=bias;
      }
      if(match!==undefined){good++;minBias=Math.min(minBias,match);maxBias=Math.max(maxBias,match);}
    }
    // A verified chained replay can have a one-sided drift relative to its
    // immediately preceding pass, which has already passed the sign-change
    // check against its canonical road. Otherwise require both signs: a
    // bridge consistently above its parallel path is never a certificate.
    // A short same-level certificate is stricter, not a bypass of the bridge guard:
    // require 93% independently matched witnesses within 16 cm of actual height.
    if(rule.sameLevel ? good/witnesses>=.93 && Math.max(Math.abs(minBias),Math.abs(maxBias))<=.16 : good/witnesses>=.86 && (rule.requires || (minBias< -2 && maxBias>2)))verifiedReplays.push(rule);
  }
  const stationCount = Math.ceil(length/sampleStep);
  const step = length/stationCount, raw = [];
  let previous = null;
  for (let i = 0; i <= stationCount; i++) {
    const d = step*i, p = pointAt(d);
    let best = null, bestCost = Infinity;
    const seen = new Set();
    for (let x = Math.floor((p.x-maxSeparation)/cellSize); x <= Math.floor((p.x+maxSeparation)/cellSize); x++) {
      for (let z = Math.floor((p.z-maxSeparation)/cellSize); z <= Math.floor((p.z+maxSeparation)/cellSize); z++) {
        for (const edge of buckets.get(key(x,z)) || []) {
          if (seen.has(edge) || edge.d+minRevisitDistance>d) continue;
          seen.add(edge);
          const along = clamp((p.x-edge.x)*edge.tx+(p.z-edge.z)*edge.tz,0,edge.l);
          const station = edge.d+along, sx = edge.x+along*edge.tx, sz = edge.z+along*edge.tz;
          if (d-station<minRevisitDistance) continue;
          const dot = p.tx*edge.tx+p.tz*edge.tz, separation = Math.hypot(sx-p.x, sz-p.z);
          const calibrated = verifiedReplays.find(rule=>dot*rule.direction>.94 && d/length>=rule.from && d/length<=rule.to &&
            Math.abs((d-rule.direction*station)/length-rule.phase)<rule.tolerance && separation<rule.gap);
          if (Math.abs(dot)<.94 || separation>maxSeparation ||
              Math.abs(heightAt(station/length)-p.y)>(calibrated?.height??maxHeightDifference)) continue;
          const direction = Math.sign(dot);
          const continuation = previous && direction===previous.direction &&
            Math.abs(previous.station+direction*(d-previous.d)-station)< Math.max(12,(d-previous.d)*.5);
          const cost = separation + (continuation ? 0 : previous ? maxSeparation*2 : 0) + station/length*.2 - (calibrated?maxSeparation*3:0);
          if (cost<bestCost) { best = {i,d,station,direction,separation,calibrated}; bestCost=cost; }
        }
      }
    }
    if (best) previous=best;
    if (previous && d-previous.d>15) previous=null;
    raw.push(best);
  }
  // A single intersection, a neighbouring switchback or a short parallel fork
  // is not enough. Keep only sustained, monotonic directional matches. A short
  // patch of noisy GPS samples on a verified match may bridge a small gap.
  const ranges = [];
  let run = [];
  const save = () => {
    const sameLevel=run.length>1 && run.at(-1).d-run[0].d>=110 && run.filter(match=>match.calibrated?.sameLevel).length/run.length>=.90 &&
      run.every(match=>match.direction===1&&Math.abs(heightAt(match.station/length)-heightAt(match.d/length))<=.16);
    if (run.length>1 && run.at(-1).d-run[0].d >= minParallelRun &&
        run.length/(1+run.at(-1).i-run[0].i)>=.82 &&
        (run.filter(match=>match.separation<2.8).length/run.length>=.72 ||
         (run.at(-1).d-run[0].d>=250 && run.filter(match=>match.calibrated).length/run.length>=.90) ||
         sameLevel)) {
      // Smooth the matched *station offset*, not the world position: the
      // rider still stays exactly on the first pavement through sharp bends.
      // It also prevents projection onto adjoining source pieces from creating
      // bursts of camera speed while the logical distance advances uniformly.
      const offsetRadius = 40;
      const matches = run.map((match, index) => {
        let offset = 0, total = 0;
        const add = item => {
          const weight = 1 - Math.abs(item.d - match.d) / (offsetRadius + 1);
          offset += (item.station - item.direction * item.d) * weight;
          total += weight;
        };
        for (let i=index; i>=0 && match.d-run[i].d<=offsetRadius; i--) add(run[i]);
        for (let i=index+1; i<run.length && run[i].d-match.d<=offsetRadius; i++) add(run[i]);
        return {...match,station:clamp(match.direction*match.d+offset/total,0,length)};
      });
      ranges.push({from:run[0].d/length,to:run.at(-1).d/length,matches});
    }
    run=[];
  };
  for (const match of raw) {
    if (!match) continue;
    const prev=run.at(-1);
    if (prev && (match.direction!==prev.direction || match.d-prev.d>15 ||
        Math.abs(match.station-prev.station-(match.d-prev.d)*match.direction)>12)) save();
    run.push(match);
  }
  save();

  function rangeAt(ratio) {
    let a=0,b=ranges.length;
    while(a<b) {
      const i=(a+b)>>1;
      if(ranges[i].to<ratio) a=i+1; else b=i;
    }
    const r=ranges[a];
    return r && r.from<=ratio ? r : null;
  }
  const seamBands=ranges.flatMap(r=>[r.matches[0],r.matches.at(-1)]);
  function levelSeam(d,point){
    if(noLevelSeamRanges.some(([a,b])=>d>=a*length&&d<=b*length))return point;
    const seam=seamBands.find(match=>Math.abs(match.d-d)<=32);
    if(!seam||d<1e-6||d>length-1e-6)return point;
    // At a loop merge, two recordings may differ by metres vertically even
    // though their pavements join. Agree the visual heights *before* cutting.
    // The full GPX/grade is untouched, and this only applies at verified join
    // runs with near-level crossings, not a separate bridge or switchback.
    const seek=seam.station+seam.direction*(d-seam.d);
    let best=17, height=point.y;
    for(let x=Math.floor((point.x-17)/cellSize);x<=Math.floor((point.x+17)/cellSize);x++){
      for(let z=Math.floor((point.z-17)/cellSize);z<=Math.floor((point.z+17)/cellSize);z++){
        for(const e of buckets.get(key(x,z))||[]){
          if(e.d+e.l<seek-28||e.d>seek+28||e.d+minRevisitDistance>=d)continue;
          const along = clamp((point.x-e.x)*e.tx+(point.z-e.z)*e.tz,0,e.l);
          const gap=Math.hypot(e.x+along*e.tx-point.x,e.z+along*e.tz-point.z);
          if(gap>=best)continue;
          const y=heightAt((e.d+along)/length);
          if(Math.abs(y-point.y)>(seam.calibrated?.height??3.25))continue;
          best=gap;height=y;
        }
      }
    }
    const blend=smoothstep(clamp((17-best)/10,0,1))*smoothstep(clamp((32-Math.abs(seam.d-d))/7,0,1))
      *smoothstep(clamp(Math.min(d,length-d)/5,0,1));
    return {...point,y:point.y+(height-point.y)*blend};
  }
  function matchedStation(match, d) {
    const m=match.matches;
    let a=1,b=m.length-1;
    while(a<b) {const i=(a+b)>>1; if(m[i].d<d) a=i+1; else b=i;}
    const lo=m[a-1], hi=m[a], t=clamp((d-lo.d)/(hi.d-lo.d),0,1);
    return {ratio:(lo.station+(hi.station-lo.station)*t)/length,direction:lo.direction};
  }
  function sampleRaw(ratio, depth=0) {
    ratio=clamp(ratio,0,1);
    const d=ratio*length, point=levelSeam(d,pointAt(d)), match=depth<8 ? rangeAt(ratio) : null;
    if (!match) return point;
    const base=sampleRaw(matchedStation(match,d).ratio,depth+1);
    // Keep exact graph endpoints: synthetic loop/connector nodes have independent
    // anchors. Everywhere else fade while the second ribbon tapers to zero.
    const blend=smoothstep(clamp(Math.min((d-loEdge(match))/entryTransitionMeters,(hiEdge(match)-d)/transitionMeters),0,1));
    return {x:point.x+(base.x-point.x)*blend,z:point.z+(base.z-point.z)*blend,
      y:point.y+(base.y-point.y)*blend,tx:point.tx,tz:point.tz};
  }
  const loEdge = range => range.from*length, hiEdge = range => range.to*length;
  function sample(ratio) {
    const p=sampleRaw(ratio);
    // Only a certified replay may replace a known optical entrance step.
    // Cubic Hermite matches endpoint heights AND slopes; the narrow
    // Borderlands entrance also delays its horizontal merge until at grade.
    // Preserve recorded profiles and the lower bridge clearance.
    if(!verifiedReplays.length)return p;
    const window=smoothSeamWindows.find(([a,b])=>ratio>a&&ratio<b&&ranges.some(r=>r.from>a&&r.from<b));
    if(!window)return p;
    const lateral=lateralSeamWindows.find(([a,,,b])=>ratio>=a&&ratio<=b);
    let shift=0,y;
    if(lateral){
      const [lo,full,hold,hi,amount,join]=lateral;
      shift=amount*smoothstep(clamp((ratio-lo)/(full-lo),0,1))*smoothstep(clamp((hi-ratio)/(hi-hold),0,1));
      const owned=q=>{const r=rangeAt(q);return r?sampleRaw(matchedStation(r,q*length).ratio).y:sampleRaw(q).y;};
      const h=1/length,t=clamp((ratio-lo)/(join-lo),0,1),y0=sampleRaw(lo).y,y1=owned(join),m0=(y0-sampleRaw(lo-h).y)*(join-lo)/h,m1=(owned(join+h)-y1)*(join-lo)/h;
      y=ratio>=join?owned(ratio):(2*t*t*t-3*t*t+1)*y0+(t*t*t-2*t*t+t)*m0+(-2*t*t*t+3*t*t)*y1+(t*t*t-t*t)*m1;
    }else{
      const [a,b]=window,h=1/length,t=(ratio-a)/(b-a),y0=sampleRaw(a).y,y1=sampleRaw(b).y;
      const m0=(sampleRaw(a).y-sampleRaw(a-h).y)*(b-a)/h,m1=(sampleRaw(b+h).y-sampleRaw(b).y)*(b-a)/h;
      y=(2*t*t*t-3*t*t+1)*y0+(t*t*t-2*t*t+t)*m0+(-2*t*t*t+3*t*t)*y1+(t*t*t-t*t)*m1;
    }
    return {...p,x:p.x+.22*shift,z:p.z+.9755*shift,y};
  }

  const fade = transitionMeters/length, entryFade=entryTransitionMeters/length;
  function pavementRanges(from,to) {
    const visible=[];
    let cursor=from;
    for(const range of ranges) {
      const start=range.from+entryFade, end=range.to-fade;
      if(end<=cursor || start>=to) continue;
      if(start>cursor) visible.push({from:cursor,to:Math.min(start,to)});
      cursor=Math.max(cursor,end);
    }
    if(cursor<to) visible.push({from:cursor,to});
    return visible;
  }
  function pavementOwnerAt(ratio, depth=0) {
    const match=depth<8?rangeAt(ratio):null;
    if (!match || ratio<match.from+entryFade-1e-9 || ratio>match.to-fade+1e-9) return {ratio,direction:1};
    const next=matchedStation(match,ratio*length), owner=pavementOwnerAt(next.ratio,depth+1);
    return {ratio:owner.ratio,direction:owner.direction*next.direction};
  }
  function isSeam(ratio) {
    return ranges.some(r=>Math.abs(ratio-r.from)<entryFade*1.9||Math.abs(ratio-r.to)<fade*1.9);
  }
  const junctionPaintRanges = ranges.flatMap(r=>{
    const a=r.matches[0], b=r.matches.at(-1), fade=transitionMeters;
    return [[a.d-8,a.d+entryTransitionMeters+2],[b.d-fade-2,b.d+8],
      [a.station-6,a.station+16],[b.station-16,b.station+6]].map(([from,to])=>[clamp(from/length,0,1),clamp(to/length,0,1)]);
  });
  return {length,sample,pavementRanges,pavementOwnerAt,isSeam,junctionPaintRanges,weldAt:ratio=>!weldlessRanges.some(([a,b])=>ratio>=a&&ratio<=b),
    // Do not trim a rising approach against the earlier road while it is
    // still below that road; only at matched pavement height (8 cm).
    clipToleranceAt:ratio=>closeClipRanges.some(([a,b])=>ratio>=a&&ratio<=b)?.08:3.25,ranges:ranges.map(({from,to})=>({from,to})),
    ribbonScale(ratio) {
      const r=rangeAt(ratio);
      return r ? 1-smoothstep(clamp(Math.min((ratio*length-loEdge(r))/entryTransitionMeters,(hiEdge(r)-ratio*length)/transitionMeters),0,1)) : 1;
    }};
}

// X/Z subtraction for two triangles sharing the same grade plane. Keep the
// subject UVs; weld cut edges to the owned pavement's y to close the joint.
const sideOf = (p,a,b) => (b[0]-a[0])*(p[2]-a[2]) - (b[2]-a[2])*(p[0]-a[0]);
const area = polygon => polygon.slice(1,-1).reduce((sum,p,i)=>sum+sideOf(polygon[i+2],polygon[0],p),0);
const bezierVertex = (a,b,t) => a.map((v,i)=>v+(b[i]-v)*t);
const onPlane = (vertex, [a,b,c]) => {
  const d=sideOf(c,a,b);
  if(Math.abs(d)<1e-8)return;
  vertex[1]=a[1]+(b[1]-a[1])*sideOf(vertex,c,a)/d+(c[1]-a[1])*sideOf(vertex,a,b)/d;
};
function splitOnPlane(poly,a,b,winding) {
  const inside=[],outside=[], crossings=[];
  for(let i=0;i<poly.length;i++) {
    const p=poly[i], q=poly[(i+1)%poly.length], dp=sideOf(p,a,b)*winding, dq=sideOf(q,a,b)*winding;
    if(dp>=-1e-7) inside.push(p);
    if(dp<=1e-7) outside.push(p);
    if((dp>1e-7 && dq< -1e-7) || (dp< -1e-7 && dq>1e-7)) {
      const r=bezierVertex(p,q,dp/(dp-dq)); crossings.push(r);inside.push(r);outside.push(r);
    }
  }
  return {inside,outside,crossings};
}
export function subtractPavementTriangle(subject, owner, weld = true) {
  const winding=Math.sign(area(owner));
  if(!winding) return [subject];
  let inner=subject;
  const fragments=[], crossings=[];
  for(let i=0;i<3;i++) {
    const split=splitOnPlane(inner,owner[i],owner[(i+1)%3],winding);
    if(Math.abs(area(split.outside))>1e-6) fragments.push(split.outside);
    crossings.push(...split.crossings);
    inner=split.inside;
    if(Math.abs(area(inner))<1e-6) return [subject];
  }
  if(weld) for(const p of crossings) if(owner.every((a,i)=>sideOf(p,a,owner[(i+1)%3])*winding>=-1e-6)) onPlane(p,owner);
  return fragments;
}

const boundsFor = vs => [Math.min(...vs.map(v=>v[0])),Math.min(...vs.map(v=>v[2])),Math.max(...vs.map(v=>v[0])),Math.max(...vs.map(v=>v[2]))];
function overlaps(a,b) { return a[0]<b[2] && a[1]<b[3] && a[2]>b[0] && a[3]>b[1]; }
export function makeRoadSeamClipper(corridor, roadPieces, edgesAt) {
  const cells=new Map(),cell=12, rowCache=new Map();
  const indexed=(box,visit)=>{
    for(let x=Math.floor(box[0]/cell);x<=Math.floor(box[2]/cell);x++)
      for(let z=Math.floor(box[1]/cell);z<=Math.floor(box[3]/cell);z++)visit(`${x}:${z}`);
  };
  const frame=ratio=>{
    if(!rowCache.has(ratio))rowCache.set(ratio,edgesAt(ratio));
    return rowCache.get(ratio);
  };
  for (const {from,to,steps} of roadPieces) {
    let a=frame(from);
    for(let i=1;i<=steps;i++) {
      const ratio=from+(to-from)*i/steps,b=frame(ratio);
      for(const tri of [[a[0],a[1],b[0]],[a[1],b[1],b[0]]]) {
        const bounds=boundsFor(tri), record={tri,bounds,ratio};
        indexed(bounds,key=>{
          if(!cells.has(key))cells.set(key,[]);
          cells.get(key).push(record);
        });
      }
      a=b;
    }
  }
  function renderClip(ratio,triangle,isSeam,earlierOwns,weld=true,tolerance=3.25){
      if(!isSeam(ratio))return [triangle];
      const bounds=boundsFor(triangle), records=new Set();
      const y=triangle.reduce((sum,v)=>sum+v[1]/3,0);
      indexed(bounds,key=>{
        for(const record of cells.get(key)||[]) {
          if(!earlierOwns(ratio,record.ratio) || !overlaps(record.bounds,bounds))continue;
          if(Math.abs(y-record.tri.reduce((sum,v)=>sum+v[1]/3,0))>tolerance)continue;
          records.add(record);
        }
      });
      let result=[triangle];
      for(const {tri} of records) {
        result=result.flatMap(poly=>subtractPavementTriangle(poly,tri,weld));
        if(!result.length)break;
      }
      return result;
  }
  const clipper = {
    isSeam:corridor.isSeam,
    surfaceHeight(x,z,referenceY,tolerance=3.25) {
      const probe=[x,0,z];
      let best=Infinity, height;
      for(const record of cells.get(`${Math.floor(x/cell)}:${Math.floor(z/cell)}`)||[]) {
        const {tri,ratio,bounds}=record;
        if(x<bounds[0]-1e-8||x>bounds[2]+1e-8||z<bounds[1]-1e-8||z>bounds[3]+1e-8)continue;
        // Test the emitted triangles, not the pre-cut strip. This keeps the
        // wheels on the owned pavement when the GPX would float above a merge.
        const polygons=record.polygons??=clipper.clip(ratio,tri);
        for(const polygon of polygons) for(let i=1;i<polygon.length-1;i++){
          const [a,b,c]=[polygon[0],polygon[i],polygon[i+1]], w=Math.sign(sideOf(c,a,b));
          if(!w||sideOf(probe,a,b)*w< -1e-8||sideOf(probe,b,c)*w< -1e-8||sideOf(probe,c,a)*w< -1e-8)continue;
          onPlane(probe,[a,b,c]);
          const diff=Math.abs(probe[1]-referenceY);
          if(diff<best&&diff<tolerance){best=diff;height=probe[1];}
        }
      }
      return height;
    },
    clip(ratio,triangle) {
      return renderClip(ratio,triangle,corridor.isSeam,(current,owner)=>(current-owner)*corridor.length>=80,corridor.weldAt?.(ratio)!==false,corridor.clipToleranceAt?.(ratio)??3.25);
    },
    forConnector(isSeam) {
      return {
        isSeam,
        // The already levelled synthetic approach is clipped in X/Z only.
        // Welding every tiny cut to a different neighbouring triangle creates
        // almost vertical slivers on a shallow synthetic climb.
        clip:(ratio,triangle)=>renderClip(ratio,triangle,isSeam,()=>true,false,.55),
        surfaceHeight:(x,z,y)=>clipper.surfaceHeight(x,z,y,.55)
      };
    }
  };
  return clipper;
}
