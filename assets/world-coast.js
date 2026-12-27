/** Shoreline south of the road network; positive z points toward the sea. */
const shore=[[-6000,2310],[-4800,2040],[-4200,1785],[-3600,1635],[-3000,1515],[-2400,1365],[-1920,1320],[1500,1545],[4200,1890],[6000,2280]];
const SHORE_OFFSET=30;
const MIN_BASE_SHORE=Math.min(...shore.map(([,z])=>z))+SHORE_OFFSET;
export function baseCoastline(x) {
 for(let i=1;i<shore.length;i++) if(x<=shore[i][0]) {const a=shore[i-1],b=shore[i],t=Math.max(0,(x-a[0])/(b[0]-a[0]));return a[1]+(b[1]-a[1])*t+SHORE_OFFSET;}
 return shore.at(-1)[1]+SHORE_OFFSET;
}
/** Precompute a smooth coastal envelope with a beach beyond every road. */
export function createWorldCoastline(points,{step=80,reach=800,margin=90,slope=.7}={}) {
 const bins=new Map();
 for(const p of points) {
  if(!Number.isFinite(p.x)||!Number.isFinite(p.z))continue;
  // A road may influence lower shore far away from its own x. Only stop
  // sampling once its cone is below the minimum possible base shoreline;
  // a local-height cutoff can drop a still-dominant cone in one grid cell.
  const localReach=Math.max(reach,(p.z+margin-MIN_BASE_SHORE)/slope),r=Math.ceil(localReach/step);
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
// Keep this overlap small: it only covers the last few metres of wet beach,
// not the backshore or road. Creek meshes never enter this run-up code.
export const coastalSwashOverlap = 2.4;

export function patchCoastalWater(shader,{time,sky,sunDir,sunAmount,detail={value:.58},simulatedFloorLift={value:0}}){
 const {ocean:o,creek:c}=coastalWaterRanges;
 shader.uniforms.uWaveTime=time;shader.uniforms.uSkyCol=sky;shader.uniforms.uSunDir=sunDir;shader.uniforms.uCoastSun=sunAmount;shader.uniforms.uSeaDetail=detail;shader.uniforms.uSimulatedSeaFloorLift=simulatedFloorLift;
 shader.vertexShader='uniform float uWaveTime,uSimulatedSeaFloorLift; attribute float aShoreDist; attribute float aOcean; varying vec3 vWaterWorld; varying float vShoreDist; varying float vOcean;\n'+
 shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
   float overlap=aOcean*${coastalSwashOverlap.toFixed(1)}*(1.-smoothstep(0.,21.,aShoreDist))*(1.-step(.001,uSimulatedSeaFloorLift));
   transformed.z-=overlap;
   float rise=aOcean*smoothstep(-1.,28.,aShoreDist);
   float y1=dot(transformed.xz,vec2(.030,.037))+uWaveTime*.65;
   float y2=dot(transformed.xz,vec2(-.015,.057))+uWaveTime*.97;
   transformed.y+=aOcean*uSimulatedSeaFloorLift+rise*(.058*sin(y1)+.032*sin(y2))+
      aOcean*.063*(1.-smoothstep(0.,24.,aShoreDist));
   vShoreDist=aShoreDist-overlap;vOcean=aOcean;
   vWaterWorld=(modelMatrix*vec4(transformed,1.)).xyz;`);
 shader.fragmentShader='uniform float uWaveTime; uniform float uCoastSun; uniform float uSeaDetail; uniform vec3 uSkyCol; uniform vec3 uSunDir; varying vec3 vWaterWorld; varying float vShoreDist; varying float vOcean;\n'+
 'float coastHash(vec2 q){vec3 v=fract(vec3(q.xyx)*.1031);v+=dot(v,v.yzx+33.33);return fract((v.x+v.y)*v.z);}\n'+
 'float coastNoise(vec2 q){vec2 i=floor(q),f=fract(q);f=f*f*(3.-2.*f);return mix(mix(coastHash(i),coastHash(i+vec2(1.,0.)),f.x),mix(coastHash(i+vec2(0.,1.)),coastHash(i+1.),f.x),f.y);}\n'+
 shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
   vec2 p=vWaterWorld.xz;
   float d=max(0.,vShoreDist);
   float t=uWaveTime;
   float ocean=step(.5,vOcean);
   vec3 V=normalize(cameraPosition-vWaterWorld);
   float shallows=1.-smoothstep(0.,mix(${c.shallow.toFixed(1)},${o.shallow.toFixed(1)},ocean),d);
   float shelf=1.-smoothstep(mix(1.5,37.,ocean),mix(${c.deep.toFixed(1)},${o.deep.toFixed(1)},ocean),d);

   // Two swells run landward with different bearings. The short waves turn to
   // meet the beach; coarser normal detail never depends on mesh tessellation.
   float a=dot(p,vec2(.039,.072))+t*.72+.41*sin(p.x*.012);
   float b=dot(p,vec2(-.052,.101))+t*.95+.53*sin(p.y*.026);
   float k1=dot(p,vec2(.40,.81))+t*1.73+.54*sin(p.y*.35);
   float k2=dot(p,vec2(-.63,1.04))+t*1.34+.42*sin(p.x*.23);
   float chopAA=1.-smoothstep(.20,1.6,max(fwidth(k1),fwidth(k2)));
   vec2 slope=(cos(a)*vec2(.070,.108)+cos(b)*vec2(-.046,.072))*mix(.08,1.,ocean);
   slope+=vec2(cos(k1),cos(k2))*(.043+.032*uSeaDetail)*chopAA*mix(.48,1.,ocean);
   float rawRun=.62*sin(p.x*.17+t*.62)+.48*sin(p.x*.31-t*.87)+.33*sin(p.x*.07+t*1.04);
   float tideEdge=clamp(-1.06+rawRun,-2.16,.19);
   float surf=1.-smoothstep(13.,${o.surf.toFixed(1)},d);
   float along=p.x;
   float pocket=sin(along*.027+sin(along*.011)*1.6);
   // Near-shore speed drops with depth (nonlinear phase); multiple wavelengths
   // interfere instead of painting evenly spaced stripes parallel to the beach.
   float r=2.54*sqrt(max(.22,d+1.6))+t*1.37+1.42*pocket+.54*sin(along*.12-d*.18);
   float q=1.98*sqrt(max(.22,d+1.6))+t*1.09-.98*pocket-.58*sin(along*.085+d*.17);
   float crestAA=1.-smoothstep(.34,2.1,max(fwidth(r),fwidth(q)));
   float curl=surf*ocean*crestAA;
   slope.y+=curl*(.14*cos(r)+.075*cos(q));
   vec3 N=normalize(vec3(-slope.x,1.,-slope.y));
   float nearView=max(dot(N,V),0.);
   float fresnel=.022+.978*pow(1.-nearView,4.6);

   vec3 deep=mix(vec3(.046,.18,.19),vec3(.025,.105,.168),ocean);
   vec3 shelfCol=mix(vec3(.105,.27,.25),vec3(.047,.235,.259),ocean);
   vec3 shoal=mix(vec3(.238,.365,.303),vec3(.14,.37,.325),ocean);
   vec3 water=mix(mix(deep,shelfCol,shelf),shoal,shallows*.93);
   vec3 wetBed=vec3(.39,.335,.245);
   float sandVisible=1.-smoothstep(-2.,mix(2.4,8.7,ocean),vShoreDist);
   water=mix(water,wetBed,sandVisible*(.32+.49*nearView));
   float spread=coastNoise(p*.061+vec2(t*.079,t*.14));
   float foldDetail=(uSeaDetail>.43)?coastNoise(p*.17-vec2(t*.17,-t*.11)):.5;
   float folded=.52+.36*(spread-.5)+.28*(foldDetail-.5);
   float light=clamp(uCoastSun,0.,1.);
   water*=.94+.14*folded;
   // Sky reflection is deliberately broad at the horizon, not a mirrored plane.
   vec3 reflected=mix(uSkyCol*.65,uSkyCol*.94,smoothstep(.04,.40,reflect(-V,N).y));
   water=mix(water,reflected,clamp(fresnel*.83+.085,0.,.90));
   float mirror=max(dot(reflect(-V,N),normalize(uSunDir)),0.);
   water+=vec3(.99,.88,.72)*(pow(mirror,76.)*.62+pow(mirror,13.)*.045)*light;

   if(ocean>.5){
     // Distinct new breakers, ragged remnants between them, and a narrow
     // moving edge. The second crest cannot light up an entire shore band.
     float packet=.50+.56*(coastNoise(vec2(along*.35,d*.29)+vec2(-t*.28,t*.34))-.5)+.22*pocket;
     float primary=smoothstep(.69,.98,sin(r))*smoothstep(.46,.79,packet);
     float secondary=smoothstep(.77,1.,sin(q))*smoothstep(.45,.84,1.-packet);
     float wash=smoothstep(.42,.88,sin(r-.76))*.15+smoothstep(.60,.97,sin(q-.58))*.084;
     float sandEdge=vShoreDist-tideEdge;
     float edgeAA=max(.15,fwidth(sandEdge)*.72);
     float fringe=(1.-smoothstep(.1,.86+edgeAA,abs(sandEdge-.55)))*smoothstep(.03,.46,packet);
     float grain=1.;
     if(uSeaDetail>.43){
       vec2 textureP=p*vec2(4.7,7.3)+vec2(t*.54,t*.88);
       float m=smoothstep(.23,.82,coastNoise(textureP));
       grain=mix(.65,m,1.-smoothstep(.28,2.5,max(fwidth(textureP.x),fwidth(textureP.y))));
     }
     float foam=clamp((primary*.86+secondary*.48+wash)*curl*(.38+.62*grain)+fringe*.45,0.,.92);
     float windCrests=smoothstep(.70,.97,sin(a)*.58+sin(b)*.42)*smoothstep(.53,.73,spread);
     float caps=windCrests*smoothstep(12.,27.,d)*(1.-smoothstep(220.,580.,length(cameraPosition-vWaterWorld)));
     water=mix(water,vec3(.73,.82,.78),clamp(foam+caps*.48,0.,.92));
     // At the feathered limit use wet sand, not a blue line at the mesh edge.
     vec3 beachTint=wetBed*(.87+.28*folded);
     water=mix(beachTint,water,smoothstep(-edgeAA,.70+edgeAA,sandEdge));
     if(sandEdge<-.82-edgeAA)discard;
   }
   float horizonFade=smoothstep(160.,2250.,length(cameraPosition-vWaterWorld));
   diffuseColor.rgb=mix(water*(.38+.62*light),uSkyCol*.68,horizonFade*.81*ocean);`);
}
