// A small visible structure at the one retained synthetic Borderlands crossing.
// This scenery is not a new ride surface: both asphalt ribbons, their original
// grade layers, the support-height query, and the graph remain unchanged.
const UPPER='tuesday-border-close', LOWER='tuesday-border-route';
const THICKNESS=.38;
const cross=(x,z,u,v)=>x*v-z*u;
const clamp=x=>Math.max(0,Math.min(1,x));
function blend(a,b,t){return a.map((v,i)=>v+(b[i]-v)*t);}
function band(a,b,step){const n=Math.max(1,Math.ceil((b-a)/step));return Array.from({length:n+1},(_,i)=>a+(b-a)*i/n);}

export function buildBorderlandsBridge(layouts,groundHeight){
  const upper=layouts.get(UPPER),lower=layouts.get(LOWER);
  if(!upper||!lower||upper.segment.lengthMeters<300||lower.segment.lengthMeters<17730)return null;
  const rowAt=(layout,m)=>layout.row(m/layout.segment.lengthMeters);
  const roadPoint=(m,lane)=>{const {a,b}=rowAt(upper,m);return blend(b,a,.5+lane/upper.width).slice(0,3);};
  // Find the actual crossing on the revised synthetic approach. Never locate
  // the bridge by visual guess or reuse an old fixed deck station. Bound the
  // search to the certified crossing zone; reject ambiguous intersections.
  const lowerSamples=band(17490,17620,.65).map(m=>{const {a,b}=rowAt(lower,m);return {m,p:blend(a,b,.5)};});
  const upperSamples=band(upper.segment.lengthMeters-260,upper.segment.lengthMeters,.65).map(m=>({m,p:roadPoint(m,0)}));
  const crossings=[];
  for(let i=1;i<upperSamples.length;i++)for(let j=1;j<lowerSamples.length;j++){
    const A=upperSamples[i-1],B=upperSamples[i],C=lowerSamples[j-1],D=lowerSamples[j];
    const vx=B.p[0]-A.p[0],vz=B.p[2]-A.p[2],ux=D.p[0]-C.p[0],uz=D.p[2]-C.p[2],det=cross(vx,vz,ux,uz);
    if(Math.abs(det)<1e-8)continue;
    const dx=C.p[0]-A.p[0],dz=C.p[2]-A.p[2],t=cross(dx,dz,ux,uz)/det,q=cross(dx,dz,vx,vz)/det;
    if(t<0||t>=1||q<0||q>=1)continue;
    const angle=Math.abs(det)/(Math.hypot(vx,vz)*Math.hypot(ux,uz));
    if(angle<.55)continue;
    crossings.push({upper:A.m+(B.m-A.m)*t,lower:C.m+(D.m-C.m)*q,angle});
  }
  if(crossings.length!==1)return null;
  const crossing=crossings[0];
  const lowerLine=band(crossing.lower-35,crossing.lower+35,.4).map(m=>{const {a,b}=rowAt(lower,m);return blend(a,b,.5);});
  function lowerAt(p){
    let distance=Infinity,y=Infinity;
    for(let i=1;i<lowerLine.length;i++){
      const a=lowerLine[i-1],b=lowerLine[i],dx=b[0]-a[0],dz=b[2]-a[2],ll=dx*dx+dz*dz;
      if(ll<1e-8)continue;
      const x=p[0]-a[0],z=p[2]-a[2],t=clamp((x*dx+z*dz)/ll),d=Math.hypot(x-dx*t,z-dz*t);
      if(d<distance){distance=d;y=a[1]+(b[1]-a[1])*t;}
    }
    return {distance,y};
  }
  const edge=upper.width*.5, shoulder=edge+.11;
  let headroom=Infinity,supports,FROM,TO;
  // Enlarge a deck only if the full lower pavement plus its shoulder stays
  // clear of abutments and the deck never enters the start/finish apron.
  for(const span of [16.1,18,20,22,25,28,32]){
    const from=crossing.upper-span/2,to=crossing.upper+span/2;
    if(from<5||to>upper.segment.lengthMeters-5)continue;
    let clearance=Infinity;
    for(const m of band(from,to,.38))for(const lane of band(-shoulder,shoulder,.35)){
      const p=roadPoint(m,lane),under=lowerAt(p);
      if(under.distance<=lower.width/2+.18)clearance=Math.min(clearance,p[1]-THICKNESS-under.y);
    }
    const probes=[[from+.2,from+1.7],[to-1.6,to-.15]].map(([from,to])=>({from,to,
      clearance:Math.min(...band(from,to,.28).flatMap(m=>band(-shoulder,shoulder,.28).map(lane=>lowerAt(roadPoint(m,lane)).distance)))-.15
    }));
    if(!Number.isFinite(clearance)||clearance<4.0||probes.some(s=>s.clearance<lower.width/2+1.15))continue;
    FROM=from;TO=to;headroom=clearance;supports=probes;break;
  }
  if(!supports)return null;

  function solid(meters,l,r,top,bottom){
    const vertices=[],segments=meters.map(m=>[l,r].map(lane=>{
      const [x,y,z]=roadPoint(m,lane);
      return [[x,top(y,x,z),z],[x,bottom(y,x,z),z]];
    }));
    const face=(a,b,c,d)=>vertices.push(...a,...b,...c,...a,...c,...d);
    segments.slice(1).forEach((q,i)=>{
      const p=segments[i];
      face(p[0][0],p[1][0],q[1][0],q[0][0]);
      face(p[1][1],p[0][1],q[0][1],q[1][1]);
      face(p[0][1],p[0][0],q[0][0],q[0][1]);
      face(p[1][0],p[1][1],q[1][1],q[1][0]);
    });
    const p=segments[0],q=segments.at(-1);
    face(p[0][0],p[0][1],p[1][1],p[1][0]);
    face(q[1][0],q[1][1],q[0][1],q[0][0]);
    return vertices;
  }
  const deck=solid(band(FROM,TO,1.1),-shoulder,shoulder,y=>y-.055,y=>y-THICKNESS);
  const abutments=supports.flatMap(s=>solid(band(s.from,s.to,.75),-shoulder,shoulder,y=>y-THICKNESS+.022,
    (y,x,z)=>Math.min(y-THICKNESS-.18,groundHeight(x,z)-.35)));
  const parapets=[-1,1].flatMap(side=>{
    const center=side*(edge+.20), left=center-.08,right=center+.08;
    const track=solid(band(FROM,TO,1.1),left,right,y=>y+.72,y=>y+.52);
    for(const m of band(FROM+.28,TO-.28,2.52))track.push(...solid([m-.08,m+.08],left,right,y=>y+.54,y=>y-.16));
    return track;
  });
  return {deck,abutments,parapets,headroom,supports,crossing,from:FROM,to:TO};
}
