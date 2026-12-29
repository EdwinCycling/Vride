// Short vegetation follows the existing dynamic powder cover. Appearance only:
// retain plant transforms, silhouettes, alpha tests, and all existing atlas hooks.
const kinds={grass:[.96,.84],shrub:[.79,.66],scrub:[.79,.66],flower:[.92,.88],habitat:[.88,.75]};
const clamp=x=>Math.max(0,Math.min(1,x));
const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t);};
const fract=x=>x-Math.floor(x);
const mix=(a,b,t)=>a+(b-a)*t;
const hash=(x,z)=>{let q=[fract(x*.1031),fract(z*.1030),fract(x*.0973)];const d=q[0]*(q[1]+33.33)+q[1]*(q[2]+33.33)+q[2]*(q[0]+33.33);q=q.map(v=>v+d);return fract((q[0]+q[1])*q[2]);};
const noise=(x,z)=>{const a=Math.floor(x),b=Math.floor(z),u=smooth(0,1,fract(x)),v=smooth(0,1,fract(z));return mix(mix(hash(a,b),hash(a+1,b),u),mix(hash(a,b+1),hash(a+1,b+1),u),v);};
export function winterPlantWeights(kind,x,z,height,depth,strength=1){
 const [cap,tip]=kinds[kind]??[];if(cap===undefined)throw Error('Unknown winter plant kind');
 if(depth<=.001||strength<=.001)return {dormant:0,frost:0,rank:0};
 const rank=hash(x*2.7+17,z*2.7-31),drift=noise(x*.24,z*.24),lumps=noise(x*1.73,z*1.73);
 const cover=smooth(.05,.26,depth+(drift-.5)*.32+(lumps-.5)*.19)*smooth(.001,.12,depth);
 const dormant=cover*smooth(.06,.48,depth)*strength;
 const base=1-smooth(.16,.76,height),snowTipped=smooth(.18,.62,rank)*tip;
 const frost=cover*strength*mix(.24,cap,smooth(.08,.82,depth))*mix(snowTipped,1,base);
 return {dormant,frost,rank};
}
const glsl=`
uniform float uPlantWinterDepth,uPlantWinterStrength;
varying vec4 vWinterPlant;
float plantFrostHash(vec2 p){vec3 q=fract(p.xyx*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float plantFrostNoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(plantFrostHash(i),plantFrostHash(i+vec2(1,0)),f.x),mix(plantFrostHash(i+vec2(0,1)),plantFrostHash(i+vec2(1,1)),f.x),f.y);}
`;
const installed=new WeakSet();
export function bindWorldWinterPlant(material,depth,strength,kind,{meadow=false}={}){
 if(installed.has(material))return;
 const params=kinds[kind];if(!params)throw Error('Unknown winter plant kind');
 installed.add(material);
 const previous=material.onBeforeCompile,key=material.customProgramCacheKey();
 material.customProgramCacheKey=()=>key+'|world-winter-plant-v1-'+kind+(meadow?'-meadow':'');
 material.onBeforeCompile=function(shader,renderer){
  previous.call(this,shader,renderer);
  // Valid standard/Lambert fallback, never a blank ride if a new shader hook removes anchors.
  const vs=shader.vertexShader,fs=shader.fragmentShader;
  if(!vs.includes('#include <project_vertex>')||!fs.includes('#include <alphatest_fragment>')||(meadow&&!vs.includes('vec2 wxz ='))||(kind==='habitat'&&!vs.includes('attribute vec4 aHabitatCrop'))){material.userData.worldWinterPlantCompiled=false;return;}
  shader.uniforms.uPlantWinterDepth=depth;shader.uniforms.uPlantWinterStrength=strength;
  shader.vertexShader='varying vec4 vWinterPlant;\n'+vs.replace('#include <project_vertex>',`${meadow?'vec2 plantRoot=wxz;':`vec4 plantRoot4=vec4(0.,0.,0.,1.);
#ifdef USE_INSTANCING
plantRoot4=instanceMatrix*plantRoot4;
#endif
vec2 plantRoot=(modelMatrix*plantRoot4).xz;`}
 float winterEligible=${kind==='habitat'?`float((aHabitatCrop.x>.75&&aHabitatCrop.y>2./3.)||(aHabitatCrop.x<.25&&aHabitatCrop.y>1./3.&&aHabitatCrop.y<2./3.)||(aHabitatCrop.x>.25&&aHabitatCrop.x<.5&&aHabitatCrop.y<1./3.))`:'1.'};
 vWinterPlant=vec4(plantRoot,clamp(position.y,0.,1.),winterEligible);
 #include <project_vertex>`);
  shader.fragmentShader=glsl+fs.replace('#include <alphatest_fragment>',`#include <alphatest_fragment>
 if(uPlantWinterDepth>.001&&uPlantWinterStrength>.001&&vWinterPlant.w>.5){
  vec2 root=vWinterPlant.xy;float height=vWinterPlant.z;
  float rank=plantFrostHash(root*2.7+vec2(17.,-31.));
  float drift=plantFrostNoise(root*.24),lumps=plantFrostNoise(root*1.73);
  float cover=smoothstep(.05,.26,uPlantWinterDepth+(drift-.5)*.32+(lumps-.5)*.19)*smoothstep(.001,.12,uPlantWinterDepth);
  float dormant=cover*smoothstep(.06,.48,uPlantWinterDepth)*uPlantWinterStrength;
  float base=1.-smoothstep(.16,.76,height),snowTipped=smoothstep(.18,.62,rank)*${params[1].toFixed(2)};
  float frost=cover*uPlantWinterStrength*mix(.24,${params[0].toFixed(2)},smoothstep(.08,.82,uPlantWinterDepth))*mix(snowTipped,1.,base);
  float lum=dot(diffuseColor.rgb,vec3(.2126,.7152,.0722));
  vec3 husk=mix(vec3(.30,.25,.19),vec3(.65,.59,.46),rank)*(.62+.52*sqrt(clamp(lum,0.,1.)));
  vec3 powder=vec3(.84,.9,.98)*(.94+.115*drift+.04*lumps)*(.87+.13*sqrt(clamp(lum,0.,1.)));
  diffuseColor.rgb=mix(mix(diffuseColor.rgb,husk,dormant),powder,frost);
 }`);
  material.userData.worldWinterPlantCompiled=true;
 };
}
