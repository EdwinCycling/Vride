import {makeRoadIndex} from './world-roadbed.js?v=1';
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
  function near(kind,x,z){
    const c=corridors[kind];if(!c.presence.has(Math.floor(x/c.cell)+Math.floor(z/c.cell)*1048576))return null;
    return c.index.nearest(x,z,c.influence);
  }
  return (base,x,z,closest,protectWater,protectRavine)=>{
    const trail=near('trail',x,z),wind=near('wind',x,z);
    const useTrail=trail && (!wind || trail.d<wind.d);
    const road=useTrail?trail:wind;
    if(!road)return base;
    const h=useTrail?pineWoodlandRelief(base,road,x,z,typeof protectWater==='function'?protectWater(x,z):protectWater,protectRavine):windCanyonRelief(base,road,x,z,lengthMeters);
    if(!closest||closest.kind===road.kind)return h;
    // Leave the connecting coastal road and unrelated neighbouring trails alone.
    return base+(h-base)*smooth(16,87,closest.d);
  };
}
