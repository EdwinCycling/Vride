/** Shoreline south of the road network; positive z points toward the sea. */
export function baseCoastline(x) {
 const shore=[[-6000,2310],[-4800,2040],[-4200,1785],[-3600,1635],[-3000,1515],[-2400,1365],[-1920,1320],[1500,1545],[4200,1890],[6000,2280]];
 for(let i=1;i<shore.length;i++) if(x<=shore[i][0]) {const a=shore[i-1],b=shore[i],t=Math.max(0,(x-a[0])/(b[0]-a[0]));return a[1]+(b[1]-a[1])*t+30;}
 return shore.at(-1)[1]+30;
}
/** Precompute a smooth coastal envelope with a beach beyond every road. */
export function createWorldCoastline(points,{step=80,reach=800,margin=90,slope=.7}={}) {
 const bins=new Map();
 for(const p of points) {
  if(!Number.isFinite(p.x)||!Number.isFinite(p.z))continue;
  const localReach=Math.max(reach,(p.z+margin-baseCoastline(p.x)+400)/slope),r=Math.ceil(localReach/step);
  const center=Math.round(p.x/step);
  for(let i=center-r;i<=center+r;i++) {const x=i*step,dist=Math.abs(x-p.x);if(dist>localReach)continue;const h=p.z+margin-dist*slope;if(h>(bins.get(i)??-Infinity))bins.set(i,h);}
 }
 return x=>{const f=x/step,i=Math.floor(f),t=f-i;const a=Math.max(baseCoastline(i*step),bins.get(i)??-Infinity),b=Math.max(baseCoastline((i+1)*step),bins.get(i+1)??-Infinity);return a+(b-a)*t;};
}

const smoothCoast=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);};
export function coastalDuneRise(x,inland,roadDistance=Infinity){
 const backshore=smoothCoast(22,52,inland)*(1-smoothCoast(99,148,inland));
 const distance=smoothCoast(27,63,roadDistance);
 const arc=inland-61-13*Math.sin(x*.0063)-9*Math.sin(x*.011+.7);
 const ridge=Math.exp(-(arc*arc)/570);
 const lumps=.56+.25*Math.sin(x*.013+inland*.035)+.18*Math.cos(x*.020-inland*.052);
 return backshore*distance*ridge*(3.25+5.25*lumps);
}
export const coastalWaterRanges=Object.freeze({
 ocean:Object.freeze({surf:26,shallow:155,deep:720}),
 creek:Object.freeze({surf:1.8,shallow:5,deep:10})
});
export function patchCoastalWater(shader,{time,sky,sunDir,sunAmount}){
 const {ocean:o,creek:c}=coastalWaterRanges;
 shader.uniforms.uWaveTime=time;shader.uniforms.uSkyCol=sky;shader.uniforms.uSunDir=sunDir;shader.uniforms.uCoastSun=sunAmount;
 shader.vertexShader='uniform float uWaveTime; attribute float aShoreDist; attribute float aOcean; varying vec3 vWaterWorld; varying float vShoreDist; varying float vOcean; varying vec2 vWaveSlope;\n'+
 shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
   float w1=transformed.x*.027+transformed.z*.014+uWaveTime*.92;
   float w2=transformed.x*.035-transformed.z*.041-uWaveTime*.73;
   float swell=mix(.19,1.,aOcean)*smoothstep(0.,mix(1.0,12.0,aOcean),aShoreDist);
   transformed.y+=swell*(.095*sin(w1)+.042*sin(w2));
   vShoreDist=aShoreDist;vOcean=aOcean;
   vWaveSlope=swell*(cos(w1)*vec2(.055,.041)+cos(w2)*vec2(.029,-.035));
   vWaterWorld=(modelMatrix*vec4(transformed,1.)).xyz;`);
 shader.fragmentShader='uniform float uWaveTime; uniform float uCoastSun; uniform vec3 uSkyCol; uniform vec3 uSunDir; varying vec3 vWaterWorld; varying float vShoreDist; varying float vOcean; varying vec2 vWaveSlope;\n'+
 shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
   vec2 p=vWaterWorld.xz;
   float d=max(0.,vShoreDist);
   float shallows=1.-smoothstep(0.,mix(${c.shallow.toFixed(1)},${o.shallow.toFixed(1)},vOcean),d);
   float sea=1.-smoothstep(mix(1.5,50.,vOcean),mix(${c.deep.toFixed(1)},${o.deep.toFixed(1)},vOcean),d);
   float phaseA=dot(p,vec2(.72,.93))+.69*sin(p.y*.29)-uWaveTime*1.14;
   float phaseB=dot(p,vec2(-.45,1.52))+.65*sin(p.x*.44)+uWaveTime*.85;
   vec2 chop=vec2(sin(phaseA),cos(phaseB))*(1.-smoothstep(.48,2.4,max(fwidth(phaseA),fwidth(phaseB))));
   float folds=.5+.5*sin(p.x*.113+p.y*.067+uWaveTime*.62)*sin(p.y*.122-p.x*.049-uWaveTime*.51);
   vec3 N=normalize(vec3(vWaveSlope.x+chop.x*.048,1.,vWaveSlope.y+chop.y*.042));
   vec3 V=normalize(cameraPosition-vWaterWorld);
   float nearView=max(dot(N,V),0.);
   float fresnel=pow(1.-nearView,4.0);
   vec3 blue=mix(vec3(.042,.23,.26),vec3(.034,.18,.27),vOcean);
   vec3 seaGreen=mix(vec3(.14,.37,.38),vec3(.095,.38,.43),vOcean);
   vec3 shoal=mix(vec3(.28,.50,.45),vec3(.22,.55,.48),vOcean);
   vec3 water=mix(mix(blue,seaGreen,sea),shoal,shallows*.83);
   vec3 bed=mix(vec3(.47,.43,.32),vec3(.57,.53,.40),vOcean);
   water=mix(water,bed,shallows*shallows*nearView*(.17+.28*folds));
   water=mix(water,uSkyCol*.86,clamp(fresnel*.68+.10,0.,.77));
   float spark=pow(max(dot(reflect(-V,N),normalize(uSunDir)),0.),36.);
   water+=vec3(.94,.77,.56)*spark*(.38+.48*folds)*uCoastSun*(1.-shallows*.4);
   float surf=1.-smoothstep(vOcean*4.,mix(${c.surf.toFixed(1)},${o.surf.toFixed(1)},vOcean),d);
   float along=vOcean*p.x*.080+(1.-vOcean)*dot(p,vec2(.31,-.27));
   float roll=d*mix(3.1,.64,vOcean)-uWaveTime*mix(1.1,1.45,vOcean)+1.4*sin(along);
   float crest=smoothstep(.71,.95,sin(roll));
   float fringe=smoothstep(.41,.78,folds*.52+(.5+.5*sin(along*4.1+p.y*.04))*.48);
   float foamGrain=.5+.5*sin(p.x*3.1+p.y*2.7-uWaveTime*.69)*sin(p.x*.8-p.y*4.9);
   float grainWeight=1.-smoothstep(.75,2.4,max(fwidth(p.x*3.1+p.y*2.7),fwidth(p.x*.8-p.y*4.9)));
   float foamBreak=smoothstep(.22,.80,fringe*.64+mix(.52,foamGrain,grainWeight)*.36);
   float ring=crest*surf*(.09+.70*foamBreak)*mix(.32,1.,vOcean);
   water=mix(water,vec3(.79,.88,.84),clamp(ring,0.,.73));
   diffuseColor.rgb=water*(.72+.28*uCoastSun);`);
}
