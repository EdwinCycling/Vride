// Shared natural Alpine visibility and visual snow retention; no weather/grade/physics ownership.
const smooth=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);};
export const alpineNaturalScope=(region,simulated,world=false,xmas=false)=>!!simulated&&!world&&!xmas&&(region==='sellaronda'||region==='france');
// Correct only clear high-altitude background air (consistent with existing WORLD fair-weather density).
// Auto snowfall retains the full existing heavy-snow contribution. Deliberate fog, cloud and wet weather stay unchanged.
export function alpineFairFog(weather,{region,simulated,world=false,xmas=false,height,base,fairSelected,climate,enabled=true}){
 if(!enabled||!fairSelected||!alpineNaturalScope(region,simulated,world,xmas)||!Number.isFinite(height)||!Number.isFinite(weather?.fog)||!Number.isFinite(base?.fog)||!Number.isFinite(climate?.snow)||Math.max(weather.rain??0,weather.hail??0,weather.storm??0)>.005)return weather;
 const altitude=smooth(900,1800,height),fair=(1-smooth(.00070,.00084,base.fog))*(1-smooth(.005,.15,Math.max(base.rain??0,base.snow??0))),auto=Math.max(0,Math.min(1,climate.snow));
 const reduction=.00027*altitude*fair*(1-auto);if(reduction<=0)return weather;
 const fog=Math.max(.00043,weather.fog-reduction);return fog<weather.fog?{...weather,fog}:weather;
}
// Numeric companion for GLSL: exposed mapped/verified rock retains less snow. Keep roads, close terrain, and non-rock unchanged.
export function alpineRockSnowLoad(rock,normalY,distance,enabled=1){
 if(![rock,normalY,distance,enabled].every(Number.isFinite))return .155;
 const rockFace=smooth(.48,.92,rock),steep=smooth(.04,.40,1-Math.abs(normalY)),far=smooth(80,160,distance),strength=Math.max(0,Math.min(1,enabled));
 return .155+strength*far*rockFace*(.36+.22*steep);
}

// Camera-distance + screen footprint limiter for the existing high-frequency snow field.
export function alpineSnowCoherence(distance,footprint,enabled=1){
 if(![distance,footprint,enabled].every(Number.isFinite))return 0;
 return Math.max(0,Math.min(1,enabled))*smooth(80,160,distance)*Math.max(smooth(240,750,distance),smooth(.5,2,footprint));
}
