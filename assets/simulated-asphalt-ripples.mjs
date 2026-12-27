// Visual-only SIM asphalt rain film normals. Calibrated to restrained
// centimetre-scale transient ring motifs; not a measured hydrology model.
const clamp=x=>Math.max(0,Math.min(1,x));
const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t);};
const primary=Object.freeze({cellsPerM:8,radiusM:.040,probability:.28,weight:1});
const secondary=Object.freeze({cellsPerM:5.5,radiusM:.058,probability:.12,weight:.65});
export const SIM_ASPHALT_RIPPLE_PROFILE=Object.freeze({gain:.20,primary,secondary,activeFraction:.55,fadeStartM:8,fadeEndM:22});
export const simAsphaltRippleEnvelope=life=>smooth(0,.15,life)*(1-smooth(.70,1,life));
export const simAsphaltFilmWeight=textureRoughness=>.20+.80*(1-smooth(.35,.73,textureRoughness));
export const simAsphaltRippleFade=distance=>1-smooth(8,22,distance);
export const simAsphaltRippleExpectedDensity=rain=>clamp(rain)*SIM_ASPHALT_RIPPLE_PROFILE.activeFraction*(primary.cellsPerM**2*primary.probability+secondary.cellsPerM**2*secondary.probability);
export function patchSimAsphaltRipples(shader){
 if(!shader?.fragmentShader?.includes('#include <normal_fragment_maps>')||shader.fragmentShader.includes('vec2 simRainRipple('))return false;
 const p=SIM_ASPHALT_RIPPLE_PROFILE;
 shader.fragmentShader=`uniform float uTime, uRain, uRoadRainRippleGain; varying vec3 vWp;
 float simRainHash(vec2 q){return fract(sin(dot(q,vec2(127.1,311.7)))*43758.5453);}
 vec2 simRainRipple(vec2 point,float t,float cells,float radius,float probability){
   vec2 p=point*cells, i=floor(p), f=fract(p)-.5;
   float h=simRainHash(i), h2=simRainHash(i+vec2(27.4,16.3));
   float clock=t*(1.3+h2*1.1)+h*7.0, cycle=floor(clock), phase=fract(clock);
   if(phase>=${p.activeFraction.toFixed(2)}) return vec2(0.0);
   vec2 eventId=i+cycle*vec2(17.0,-23.0);
   if(simRainHash(eventId+vec2(3.1,19.7))>=probability*uRain)return vec2(0.0);
   float life=phase/${p.activeFraction.toFixed(2)};
   vec2 center=(vec2(simRainHash(eventId+3.7),simRainHash(eventId+vec2(8.7,1.3)))-.5)*.11;
   vec2 d=f-center;float r=length(d), R=life*radius*cells, dr=r-R;
   float envelope=smoothstep(0.0,.15,life)*(1.0-smoothstep(.70,1.0,life));
   float cellEdge=1.0-smoothstep(.43,.5,max(abs(f.x),abs(f.y)));
   float band=dr*36.0;
   return d/max(r,.0001)*sin(dr*88.0)*exp(-band*band)*envelope*cellEdge;
 }
 `+shader.fragmentShader.replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
 if(uRain>.01){
   float film=.20;
   #ifdef USE_ROUGHNESSMAP
   float rawFilmRoughness=texture2D(roughnessMap,vRoughnessMapUv).g;
   film=.20+.80*(1.0-smoothstep(.35,.73,rawFilmRoughness));
   #endif
   vec2 rp=simRainRipple(vWp.xz,uTime,${p.primary.cellsPerM.toFixed(1)},${p.primary.radiusM.toFixed(3)},${p.primary.probability.toFixed(2)})+${p.secondary.weight.toFixed(2)}*simRainRipple(vWp.xz+13.7,uTime*.9+3.0,${p.secondary.cellsPerM.toFixed(1)},${p.secondary.radiusM.toFixed(3)},${p.secondary.probability.toFixed(2)});
   normal=normalize(normal+(viewMatrix*vec4(rp.x,0.0,rp.y,0.0)).xyz*uRoadRainRippleGain * uRain*film*(1.0-smoothstep(8.0,22.0,length(vViewPosition))));
 }
 `);return true;
}
