// Display-only ties at a few known synthetic, at-grade connections.
// No changes to the GPX, graph lengths, resistance, route geometry or unlisted bridges.
import { createPolylineSampler } from './world-scenery.js?v=7';

const clamp = (x, lo=0, hi=1) => Math.min(hi,Math.max(lo,x));
const cubic = x => { x=clamp(x);return x*x*(3-2*x); };
const blend = (a,b,t)=>a+(b-a)*t;

/** Distances are surveyed station metres on the declared edge, not camera/lap coordinates.
 * "plateau" is the interval independently checked against the road geometry;
 * the surrounding "span" eases the optical shape back to the original profile. */
export const WORLD_AT_GRADE_CONNECTIONS = Object.freeze([
  { id:'tuesday-border-close', pair:'tuesday-border-route', side:'start', span:[7,76], plateau:[19,45], maxDelta:1.9 },
  { id:'pienza-to-leuven', pair:'pienza-route', side:'start', span:[0,65], plateau:[3,34], targetWindow:[8220,8320], maxDelta:2.65, vertex:true },
  { id:'pienza-to-leuven', pair:'leuven-city-route', side:'end', span:[0,72], plateau:[3,25], target:'start', targetLength:76, maxDelta:1.65 },
  { id:'tuesday-flanders-close', pair:'tuesday-flanders-route', side:'start', span:[3,61], plateau:[11,34], maxDelta:1.6 },
  { id:'hill-to-bay', pair:'greenfell-climb', side:'start', span:[0,66], plateau:[2,23], target:'start', targetLength:76, maxDelta:1.8 },
  { id:'stelvio-gate-to-hill', pair:'greenfell-descent', side:'end', span:[0,62], plateau:[3,24], target:'end', targetLength:75, maxDelta:1.25 },
  { id:'coast-to-track', pair:'stelvio-valley-return', side:'end', span:[0,42], plateau:[3,18], target:'end', targetLength:65, maxDelta:1.05 },
  { id:'alpine-fork-to-track', pair:'alpine-junction-to-gpx-gateway', side:'start', span:[0,44], plateau:[3,20], target:'start', targetLength:65, maxDelta:1.05 },
  { id:'hill-to-bay', pair:'coast-east', side:'end', span:[0,53], plateau:[2,19], target:'start', targetLength:62, maxDelta:1.24 },
  { id:'east-bay-to-pine-trailhead', pair:'pine-hollow-mtb', side:'end', span:[0,52], plateau:[3,19], target:'start', targetLength:70, maxDelta:1.12 },
  { id:'pienza-close', pair:'pienza-route', side:'end', span:[0,29], plateau:[2,8], target:'start', targetLength:43, maxDelta:1.10, vertex:true },
  { id:'pienza-close', pair:'pienza-route', side:'start', span:[66,119], plateau:[79,99], targetWindow:[5615,5685], maxDelta:.33, vertex:true },
  { id:'pine-trailhead-to-hill', pair:'greenfell-descent', side:'end', span:[0,37], plateau:[3,16], target:'end', targetLength:56, maxDelta:.75 },
  { id:'pine-trailhead-to-hill', pair:'pine-hollow-mtb', side:'start', span:[0,23], plateau:[2,7], target:'end', targetLength:41, maxDelta:.83 },
  { id:'bay-to-coast-start', pair:'coast-west', side:'start', span:[0,43], plateau:[4,21], target:'end', targetLength:62, maxDelta:.77 },
  { id:'windy-canyon', pair:'coast-west', side:'end', span:[0,52], plateau:[3,26], target:'end', targetLength:65, maxDelta:.78 },
  { id:'tuesday-flanders-access', pair:'tuesday-flanders-route', side:'end', span:[0,25], plateau:[2,8], target:'start', targetLength:35, maxDelta:.72 },
  { id:'alpine-junction-to-gpx-gateway', pair:'pienza-route', side:'end', span:[0,27], plateau:[2,8], targetWindow:[8240,8310], maxDelta:.85 },
]);

function surfaceAccess(edge, heightAt) {
  const path=createPolylineSampler(edge.mapPoints), visual=edge.surfaceElevation, shared=edge.sharedRoad, length=edge.lengthMeters;
  return {length,point(m){
    const t=clamp(m/length), canonical=shared?.sample(t), [x,z]=canonical?[canonical.x,canonical.z]:path(t);
    const y=visual?.(t)??canonical?.y??heightAt(edge.elevationProfile,t*length);
    return { x,y,z };
  }};
}

function buildReference(spec, subject, target) {
  const subjectLength=subject.length,targetLength=target.length;
  const [offsetA,offsetB]=spec.span;
  const lo=spec.side==='end'?Math.max(0,subjectLength-offsetB):offsetA;
  const hi=spec.side==='end'?subjectLength-offsetA:Math.min(subjectLength,offsetB);
  let minX=Infinity,minZ=Infinity,maxX=-Infinity,maxZ=-Infinity,minY=Infinity,maxY=-Infinity;
  for(let m=lo;m<=hi+.01;m+=1.25){
    const p=subject.point(Math.min(m,hi));minX=Math.min(minX,p.x);maxX=Math.max(maxX,p.x);
    minZ=Math.min(minZ,p.z);maxZ=Math.max(maxZ,p.z);minY=Math.min(minY,p.y);maxY=Math.max(maxY,p.y);
  }
  const inRange=p=>p.x>=minX-17 && p.x<=maxX+17 && p.z>=minZ-17 && p.z<=maxZ+17 && p.y>=minY-3 && p.y<=maxY+3;
  const from=spec.targetWindow?clamp(spec.targetWindow[0],0,targetLength):spec.target==='end'?Math.max(0,targetLength-spec.targetLength):0;
  const to=spec.targetWindow?clamp(spec.targetWindow[1],0,targetLength):spec.target==='start'?Math.min(targetLength,spec.targetLength):targetLength;
  const steps=Math.max(2,Math.ceil((to-from)/1.35)), edges=[];
  let a=target.point(from);
  for(let i=1;i<=steps;i++){
    const b=target.point(blend(from,to,i/steps));
    if(inRange(a)||inRange(b)){
      const dx=b.x-a.x,dz=b.z-a.z,scale=dx*dx+dz*dz;
      if(scale>1e-8)edges.push({a,b,dx,dz,scale});
    }
    a=b;
  }
  return (x,z,base)=>{
    let best=Infinity, height=base, distance=Infinity;
    for(const {a,b,dx,dz,scale} of edges){
      const vx=x-a.x,vz=z-a.z,t=clamp((vx*dx+vz*dz)/scale);
      const d2=(vx-dx*t)**2+(vz-dz*t)**2, y=blend(a.y,b.y,t);
      if(d2>=16**2 || Math.abs(y-base)>spec.maxDelta)continue;
      // Preserve parallel/layered routes: a closer centerline wins, with a tiny
      // preference for the height already consistent with this declared junction.
      const cost=d2+Math.min(.3,(y-base)**2*.08);
      if(cost<best){best=cost;height=y;distance=Math.sqrt(d2);}
    }
    return {height,distance};
  };
}

function smoothCorrection(from,to,value, sigma=2.7){
  if(!(to>from))return ()=>0;
  const count=Math.max(1,Math.ceil((to-from)*3)), step=(to-from)/count;
  const radius=Math.ceil(sigma*2.7/step), kernel=Array.from({length:radius+1},(_,i)=>Math.exp(-.5*(i*step/sigma)**2));
  const values=Array.from({length:count+1},(_,i)=>value(from+i*step));
  const coefficients=values.map((_,i)=>{
    let sum=0,mass=0;
    for(let d=-radius;d<=radius;d++){
      const v=values[i+d]??0,w=kernel[Math.abs(d)];sum+=v*w;mass+=w;
    }
    const offset=i*step;
    return sum/mass*cubic(offset/2.5)*cubic((to-from-offset)/2.5);
  });
  const harmonic=(a,b)=>a*b>0?2*a*b/(a+b):0;
  return station=>{
    if(station<=from||station>=to)return 0;
    const m=(station-from)/step,i=Math.min(count-1,Math.floor(m)),t=m-i;
    const a=coefficients[i],b=coefficients[i+1],d=b-a;
    const aa=coefficients[i-1]??a,bb=coefficients[i+2]??b;
    const da=harmonic(a-aa,d),db=harmonic(d,bb-b),t2=t*t,t3=t2*t;
    return (2*t3-3*t2+1)*a+(t3-2*t2+t)*da+(-2*t3+3*t2)*b+(t3-t2)*db;
  };
}

export function crossingWindowsWeight(offset, span, plateau) {
  if(offset<=span[0] || offset>=span[1])return 0;
  const enter=clamp((offset-span[0])/(plateau[0]-span[0]||1));
  const leave=clamp((span[1]-offset)/(span[1]-plateau[1]||1));
  return cubic(enter)*cubic(leave);
}

/**
 * Compose after existing Pienza/Borderlands optical fixes, before road samples,
 * layouts, terrain fitting and the runtime ride-surface have been built.
 */
export function connectWorldCrossingHeights(segments, heightAt, specs=WORLD_AT_GRADE_CONNECTIONS) {
  const byId=new Map(segments.map(s=>[s.id,s])), accesses=new Map(), grouped=new Map();
  const access=edge=>{if(!accesses.has(edge.id))accesses.set(edge.id,surfaceAccess(edge,heightAt));return accesses.get(edge.id);};
  for(const spec of specs){
    const edge=byId.get(spec.id), foreign=byId.get(spec.pair);
    if(!edge||!foreign||edge.mapPoints?.length<2||foreign.mapPoints?.length<2||!edge.lengthMeters||!foreign.lengthMeters)continue;
    if(![edge.from,edge.to].some(id=>id!=null&&(id===foreign.from||id===foreign.to)))continue;
    if(!grouped.has(edge.id))grouped.set(edge.id,[]);
    const ref=buildReference(spec,access(edge),access(foreign));
    grouped.get(edge.id).push({spec,ref});
  }
  for(const [id, rules] of grouped){
    const segment=byId.get(id), source=access(segment);
    const offsetAt=(station,p,corner)=>{
      let offset=0;
      for(const {spec,ref} of rules){
        const m=spec.side==='end'?source.length-station:station,
          strength=crossingWindowsWeight(m,spec.span,spec.plateau);
        if(!strength)continue;
        const [x,z]=spec.vertex&&corner?corner:[p.x,p.z];
        const chosen=ref(x,z,p.y), position=1-cubic((chosen.distance-9)/7);
        offset+=(chosen.height-p.y)*strength*position;
      }
      return offset;
    };
    const offsets=rules.map(({spec})=>{
      const [a,b]=spec.span, from=spec.side==='end'?source.length-b:a,to=spec.side==='end'?source.length-a:b;
      return smoothCorrection(Math.max(0,from),Math.min(source.length,to),m=>offsetAt(m,source.point(m)),spec.vertex?3.2:2.1);
    });
    segment.surfaceElevation=ratio=>{
      const station=clamp(ratio)*source.length,p=source.point(station);
      return p.y+offsets.reduce((sum,curve)=>sum+curve(station),0);
    };
    if(rules.some(({spec})=>spec.vertex)) {
      // 'centerY' already includes the renderer's own lift. Preserve it.
      // Keep finished pavement camber modest, even where an outer edge ends
      // before the through road. The center profile remains the same.
      segment.surfaceVertexElevation=(ratio,x,z,centerY)=>{
        const station=clamp(ratio)*source.length,p=source.point(station);
        const delta=offsetAt(station,p,[x,z])-offsetAt(station,p);
        return centerY + .15*Math.tanh(delta/.15);
      };
    }
  }
  return [...grouped.keys()];
}
