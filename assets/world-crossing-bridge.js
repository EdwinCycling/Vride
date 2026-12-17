// A small visible structure at the one retained synthetic Borderlands crossing.
// This scenery is not a new ride surface: both asphalt ribbons, their original
// grade layers, the support-height query, and the graph remain unchanged.
const UPPER='tuesday-border-close', LOWER='tuesday-border-route';
const FROM=3625.55, TO=3641.65, LOWER_STATION=17572.77, THICKNESS=.38;
const clamp=x=>Math.max(0,Math.min(1,x));
function blend(a,b,t){return a.map((v,i)=>v+(b[i]-v)*t);}
function band(a,b,step){const n=Math.max(1,Math.ceil((b-a)/step));return Array.from({length:n+1},(_,i)=>a+(b-a)*i/n);}

export function buildBorderlandsBridge(layouts,groundHeight){
  const upper=layouts.get(UPPER),lower=layouts.get(LOWER);
  if(!upper||!lower||upper.segment.lengthMeters<TO||lower.segment.lengthMeters<LOWER_STATION+28)return null;
  const rowAt=(layout,m)=>layout.row(m/layout.segment.lengthMeters);
  const roadPoint=(m,lane)=>{const {a,b}=rowAt(upper,m);return blend(b,a,.5+lane/upper.width).slice(0,3);};
  const lowerLine=band(LOWER_STATION-28,LOWER_STATION+28,.4).map(m=>{const {a,b}=rowAt(lower,m);return blend(a,b,.5);});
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
  let headroom=Infinity;
  for(const m of band(FROM,TO,.38))for(const lane of band(-shoulder,shoulder,.35)){
    const p=roadPoint(m,lane),under=lowerAt(p);
    if(under.distance<=lower.width/2+.18)headroom=Math.min(headroom,p[1]-THICKNESS-under.y);
  }
  // Abutments are beyond the *full* lower pavement and a shoulder, not just
  // the lower centreline. Reject the model if either approach changes later.
  const supports=[[3625.75,3627.25],[3640.05,3641.50]].map(([from,to])=>({from,to,
    clearance:Math.min(...band(from,to,.28).flatMap(m=>band(-shoulder,shoulder,.28).map(lane=>lowerAt(roadPoint(m,lane)).distance)))-.15
  }));
  if(!Number.isFinite(headroom)||headroom<4.0||supports.some(s=>s.clearance<lower.width/2+1.15))return null;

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
  return {deck,abutments,parapets,headroom,supports};
}
