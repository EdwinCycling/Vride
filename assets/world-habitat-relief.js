import {makeRoadIndex} from './world-roadbed.js?v=11';
const smooth=(a,b,x)=>{const u=Math.max(0,Math.min(1,(x-a)/(b-a)));return u*u*(3-2*u);};
const wav=(x,z)=>Math.sin(x*.022+z*.029)*.64+Math.sin(x*.052-z*.036)*.36;

// Long formations, independent shoulders and low secondary strata. World-space
// folds break the visual symmetry while the actual travel/gradient stays unchanged.
export function windCanyonRelief(base, road, x, z, length=10000){
  const m=road.segmentProgressMeters,d=road.d,side=road.side>=0?1:-1;
  const phase=m*.0046+side*1.35;
  const apron=26+13*(1+Math.sin(phase*.67))+side*9;
  const crest=125+25*Math.sin(phase)+15*Math.sin(phase*1.61)+side*8;
  const outer=Math.min(340,crest+115+36*Math.sin(phase*.84+1));
  const mouth=smooth(0,560,m)*(1-smooth(length-640,length,m));
  const terrace=smooth(apron,crest,d)*(1-smooth(crest+16,outer,d));
  const broken=.80+.15*Math.sin(m*.006+side)+.10*wav(x,z);
  const height=(55+side*12+16*Math.sin(phase*.42))*broken*terrace*mouth;
  const channel=road.y-.58;
  return channel+(base-channel)*smooth(12,91,d)+height;
}

// Tie a trail into a woodland slope rather than a constant-section earth berm.
export function pineWoodlandRelief(base, road, x, z, protectedWater=0, protectedRavine=0){
  const m=road.segmentProgressMeters,d=road.d,side=road.side>=0?1:-1;
  const y=road.y-.62,delta=Math.abs(y-base);
  // Long shoulder on the low side; keep the opposite side much less dressed.
  const bias=Math.sin(m*.0028+.85)*side;
  const apron=19+9*(1+bias);
  const width=Math.min(300,Math.max(145,132+delta*.79+32*bias+17*Math.sin(m*.007)));
  const fold=(6-12*bias+5*wav(x,z))*smooth(6,84,d)*(1-smooth(width*.58,width,d));
  const adjusted=y+(base-y)*smooth(apron,width,d)+fold;
  // Creek / pond hollows and deliberately shaped ravines retain the native bed
  // under their decks/shorelines; there is no new earth fill across water.
  const protect=Math.max(protectedWater,protectedRavine*smooth(22,55,d)*.78);
  return adjusted+(base-adjusted)*protect;
}

// Integrate continuous contributions from the trail line, not a single nearest
// switchback's height. For parallel lines the inverse-square kernel over arc
// length approximates inverse-distance weights, so equal-distance creases
// become gradual transition slopes. The narrow exact road anchor is separate.
function pineContinuousField(points,segment){
  const cell=64, radius=300, grid=new Map(), key=(x,z)=>x+z*1048576;
  for(let i=0;i<points.length;i++){
    const p=points[i], a=points[i-1],b=points[i+1];
    const left=a?.segmentId===p.segmentId?Math.hypot(p.x-a.x,p.z-a.z):0;
    const right=b?.segmentId===p.segmentId?Math.hypot(p.x-b.x,p.z-b.z):0;
    const arc=(left+right)*.5;
    if(!arc)continue;
    const k=key(Math.floor(p.x/cell),Math.floor(p.z/cell));
    (grid.get(k)||grid.set(k,[]).get(k)).push({p,arc});
  }
  const spec=segment?.scenery?.ravine,length=segment?.lengthMeters??0;
  const ravineAt=(m,fallback)=>spec?smooth(spec.from*length,spec.from*length+165,m)*(1-smooth(spec.to*length-165,spec.to*length,m)):fallback;
  return (base,nearest,x,z,water,ravine)=>{
    if(water>=1)return base;
    let sum=0,height=0,protection=0;
    for(let j=Math.floor((z-radius)/cell);j<=Math.floor((z+radius)/cell);j++)
    for(let i=Math.floor((x-radius)/cell);i<=Math.floor((x+radius)/cell);i++){
      const entries=grid.get(key(i,j));if(!entries)continue;
      for(const {p,arc} of entries){
        const d2=(p.x-x)**2+(p.z-z)**2;if(d2>=radius*radius)continue;
        const d=Math.sqrt(d2),weight=arc*(1-smooth(175,radius,d))/(d2+9);
        sum+=weight;height+=weight*(p.y-.62);protection+=weight*ravineAt(p.segmentProgressMeters,ravine);
      }
    }
    const d=nearest.d,anchor=smooth(2,7,d);
    const weighted=sum?height/sum:base;
    const contour=(weighted+(1-anchor)*(nearest.y-.62-weighted));
    const spread=1-smooth(22,radius,d);
    const folds=4*wav(x,z)*smooth(8,40,d)*(1-smooth(140,radius,d));
    const dressed=base+(contour-base)*spread+folds;
    const ravineWeight=sum?protection/sum:ravineAt(nearest.segmentProgressMeters,ravine);
    const protect=Math.max(water,ravineWeight*smooth(22,55,d)*.78);
    return dressed+(base-dressed)*protect;
  };
}
export function createHabitatRelief(samples, segments){
  const {lengthMeters=10000}=segments.find(s=>s.id==='windy-canyon')??{};
  const corridors=Object.fromEntries(['wind','trail'].map(kind=>{
    const route=samples.filter(p=>p.kind===kind);
    const index=makeRoadIndex(route,64);
    // Cheap empty-tile lookup: skip projection on the rest of the world.
    const influence=kind==='wind'?340:300,cell=120,presence=new Set();
    for(let i=0;i<route.length;i+=9){const p=route[i];for(let z=Math.floor((p.z-influence-34)/cell);z<=Math.floor((p.z+influence+34)/cell);z++)for(let x=Math.floor((p.x-influence-34)/cell);x<=Math.floor((p.x+influence+34)/cell);x++)presence.add(x+z*1048576);}
    return [kind,{index,influence,cell,presence}];
  }));
  const pineSource=segments.find(s=>s.id==='pine-hollow-mtb');
  const pinePoints=samples.filter(p=>p.kind==='trail'&&p.segmentId?.startsWith('pine-hollow-mtb'));
  const pineIndex=pineSource&&pinePoints.length?makeRoadIndex(pinePoints,64):null;
  const pineField=pineIndex?pineContinuousField(pinePoints,pineSource):null;
  const bounds=pinePoints.reduce((b,p)=>[Math.min(b[0],p.x),Math.min(b[1],p.z),Math.max(b[2],p.x),Math.max(b[3],p.z)],[Infinity,Infinity,-Infinity,-Infinity]);
  const otherIds=new Set(pineField?samples.filter(p=>p.kind!=='trail'&&p.x>=bounds[0]-400&&p.x<=bounds[2]+400&&p.z>=bounds[1]-400&&p.z<=bounds[3]+400).map(p=>p.segmentId):[]);
  // Keep each candidate road's complete sample run: filtering individual
  // points can create an artificial spanning chord where a road re-enters.
  const otherIndex=pineField?makeRoadIndex(samples.filter(p=>otherIds.has(p.segmentId)),64):null;
  function near(kind,x,z){
    const c=corridors[kind];if(!c.presence.has(Math.floor(x/c.cell)+Math.floor(z/c.cell)*1048576))return null;
    return c.index.nearest(x,z,c.influence);
  }
  return (base,x,z,closest,protectWater,protectRavine)=>{
    const trail=near('trail',x,z),wind=near('wind',x,z);
    const useTrail=trail && (!wind || trail.d<wind.d);
    const road=useTrail?trail:wind;
    if(!road)return base;
    const water=typeof protectWater==='function'?protectWater(x,z):protectWater;
    const pine=useTrail&&pineIndex?pineIndex.nearest(x,z,300):null;
    if(pine&&pine.d<=road.d+.001){
      const h=pineField(base,pine,x,z,water,protectRavine);
      const other=otherIndex.nearest(x,z,87);
            // The exact Pine shelf has priority on its own centreline; away from
      // it, keep the adjacent paved road isolated. Both distances are continuous.
      const share=other?1-smooth(2,20,pine.d)*(1-smooth(16,87,other.d)):1;
      return base+(h-base)*share;
    }
    const h=useTrail?pineWoodlandRelief(base,road,x,z,water,protectRavine):windCanyonRelief(base,road,x,z,lengthMeters);
    if(!closest||closest.kind===road.kind)return h;
    // Leave the connecting coastal road and unrelated neighbouring trails alone.
    return base+(h-base)*smooth(16,87,closest.d);
  };
}
