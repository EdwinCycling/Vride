import {SAND_WIND_RIPPLE_GLSL} from './landscape-objects/sand-wind-material.mjs?v=1';
// The unpaved Sahara route starts on the coastal biome boundary. Give only its
// short sand approaches an explicit, continuous footprint, based on the actual
// native route geometry. No mesh, road profile, contact or trainer changes.
const STEP=110,START=85,END=745;
export function saharaEntrySegments(samples){
 const road=samples.filter(p=>p.segmentId==='sahara-dunes');if(road.length<2)return [];
 const length=road.at(-1).segmentProgressMeters;
 const at=m=>road.reduce((a,b)=>Math.abs(a.segmentProgressMeters-m)<Math.abs(b.segmentProgressMeters-m)?a:b,road[0]);
 const pairs=[];
 for(const flip of [false,true])for(let m=START;m<END;m+=STEP){
  const a=at(flip?length-m:m),b=at(flip?length-Math.min(END,m+STEP):Math.min(END,m+STEP));
  pairs.push([a.x,a.z,b.x,b.z]);
 }
 return pairs;
}
export function patchSaharaDuneShading(shader,THREE,samples){
 const segments=saharaEntrySegments(samples);if(!segments.length)return;
 shader.uniforms.uVrideNaturalRipple={value:1};
 shader.uniforms.uVrideSaharaVariety={value:1};
 shader.uniforms.uVrideSaharaEntry={value:segments.map(p=>new THREE.Vector4(...p))};
 const decl=`uniform vec4 uVrideSaharaEntry[${segments.length}];
uniform float uVrideNaturalRipple;
uniform float uVrideSaharaVariety;
${SAND_WIND_RIPPLE_GLSL}
// Fine, irregularly bending crests fade into occasional wind-smoothed patches.
// A single field drives both the sand colour and its relief normal.
vec2 vrideNaturalRipple(vec2 p){
 float u=dot(p,vec2(.81,.59)),v=dot(p,vec2(-.59,.81));
 float twist=sin(v*.37+sin(u*.13))*2.2+sin(v*1.35+u*.44)*.48;
 float phase=u*21.2+twist+sin(v*.076+u*.029)*6.;
 float envelope=mix(.18,1.,smoothstep(-.55,.65,sin(v*.22+sin(u*.37))+ .5*sin(u*.87-v*.45)));
 float detail=1.-smoothstep(.26,2.4,fwidth(phase));
 float shape=(sin(phase)+.23*sin(2.*phase-.56))*envelope;
 return vec2(shape,detail);
}
vec2 vrideSelectedSaharaRipple(vec2 p){
 if(uVrideSaharaVariety>.5)return vrideSandWindRipple(p);
 return vrideNaturalRipple(p);
}
float vrideSaharaRippleColor(vec2 p){vec2 r=vrideSelectedSaharaRipple(p);return r.x*r.y;}
float vrideSaharaFootprint(vec2 p){
 if(p.x>-5100.||p.y<1950.)return 0.;
 float d2=1.e10;
 for(int i=0;i<${segments.length};i++){
  vec4 a=uVrideSaharaEntry[i];vec2 v=a.zw-a.xy;vec2 q=p-a.xy;
  vec2 e=q-v*clamp(dot(q,v)/max(dot(v,v),.001),0.,1.);
  d2=min(d2,dot(e,e));
 }
 return 1.-smoothstep(20.*20.,108.*108.,d2);
}
`;
 const old='float desert = smoothstep(5200.,5550.,-vTerrainWorld.x)*smoothstep(2050.,2300.,vTerrainWorld.z);';
 const dune=`float desert = max(smoothstep(5200.,5550.,-vTerrainWorld.x)*smoothstep(2050.,2300.,vTerrainWorld.z),vrideSaharaFootprint(vTerrainWorld.xz));`;
 let color=shader.fragmentShader;
 if(!color.includes(old)||!color.includes('mix(1., vShade, uSunAmt)')||!color.includes('#include <normal_fragment_maps>'))return;
 // The world shade worker uses world-origin distance, not camera distance. On
 // these far western dunes, baking multiplies the live shadow map a second time.
 // Fade only this second attenuation in the nearby sand region; retain baked
 // long-range dune silhouettes, direct shadows and all non-sand lighting.
 color=color.replace(old,dune).replace('(.111*sin(phase)+.036*sin(2.*phase-.56))*nearGrain','mix((.111*sin(phase)+.036*sin(2.*phase-.56))*nearGrain,.062*vrideSaharaRippleColor(sandP),uVrideNaturalRipple)').replace('mix(1., vShade, uSunAmt)','mix(1., mix(vShade,1.,desert*(1.-smoothstep(70.,165.,vTerrainDist))), uSunAmt)');
 // Apply only within the existing desert mask and shared sand texture.
 // Keep this separate from the ripple field, preserving the old A/B branch.
 color=color.replace('gc=mix(gc,sand,desert);',`if(uVrideSaharaVariety>.5) sand*=mix(vec3(.94,.92,.89),vec3(1.05,1.06,1.06),vrideSandSedimentTone(sandP));
      gc=mix(gc,sand,desert);`);
 color=color.replace('#include <normal_fragment_maps>',`vec3 duneMacroNormal=normal;
#include <normal_fragment_maps>
if(desert>.001){
 // The common terrain uses a grass normal map. Suppress that coarse texture on
 // sand and perturb the real dune normal with subtle directional wind ripples.
 normal=normalize(mix(normal,duneMacroNormal,desert*.94));
 vec2 dp=vTerrainWorld.xz;float ph=dot(dp,vec2(.81,.59))*11.9+1.5*sin(dot(dp,vec2(-.37,.91))*.68)+.58*sin(dp.y*1.35);
 float detail=1.-smoothstep(.26,2.4,fwidth(ph));
 vec2 selectedSaharaRipple=vrideSelectedSaharaRipple(dp);
 float ripple=mix(.007*sin(ph)+.0018*sin(2.*ph-.56),.0032*selectedSaharaRipple.x,uVrideNaturalRipple);
 vec3 q0=dFdx(vViewPosition),q1=dFdy(vViewPosition),r1=cross(q1,duneMacroNormal),r2=cross(duneMacroNormal,q0);
 float det=dot(q0,r1);
 if(abs(det)>1.e-6){vec3 g=sign(det)*(dFdx(ripple)*r1+dFdy(ripple)*r2);normal=normalize(abs(det)*normal-g*(desert*mix(detail,selectedSaharaRipple.y,uVrideNaturalRipple)));}
}
`);
 // The shared terrain vertex tint is green at the biome boundary. Keep the
 // far field and non-sand shading intact, but make nearby sand warm and neutral.
 color=color.replace('#include <color_fragment>',`#if defined(USE_COLOR_ALPHA)
 diffuseColor *= vec4(mix(vColor.rgb,vec3(1.05,1.,.89),desert*(1.-smoothstep(95.,250.,vTerrainDist))*.8),vColor.a);
#elif defined(USE_COLOR)
 diffuseColor.rgb *= mix(vColor,vec3(1.05,1.,.89),desert*(1.-smoothstep(95.,250.,vTerrainDist))*.8);
#endif`);
 shader.fragmentShader=decl+color;
}
