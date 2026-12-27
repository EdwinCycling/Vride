// Original procedural leaf/needle and bark pigment, no photographic texture.
// Local object coordinates, fixed 3D surface (not camera-facing planes).
const SIZE=128,TAU=Math.PI*2;
const rng=seed=>()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export function makeAlpineSurfacePixels(kind){
 if(!['broad','pine'].includes(kind))throw Error('Unknown Alpine surface');
 const r=rng(kind==='pine'?827713:349157),n=SIZE,field=new Float32Array(n*n),green=new Float32Array(n*n),data=new Uint8Array(n*n*4),k=(x,y)=>(y&(n-1))*n+(x&(n-1));
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){const i=k(x,y);field[i]=82+22*Math.sin(TAU*(x*3+y*2)/n)+21*Math.cos(TAU*(x*2-y*5)/n)+13*Math.sin(TAU*(x*7+y*3)/n);green[i]=123+15*Math.cos(TAU*(x*3-y*2)/n);}
 // A stamp is a small overlapping leaf or drooping needle-spray silhouette.
 // Periodic wrap is exact; multiple orientations and optical layers give
 // natural self-shadow variation rather than independent white-noise dots.
 for(let i=0;i<(kind==='pine'?880:245);i++){
  const cx=r()*n,cy=r()*n,angle=kind==='pine'?(r()-.5)*2.5:r()*TAU,co=Math.cos(angle),si=Math.sin(angle),a=kind==='pine'?2.8+r()*4.6:2.1+r()*3.2,b=kind==='pine'?.45+r()*.65:1.05+r()*1.8,pigment=76+r()*145,span=Math.ceil(a+2);
  for(let y=Math.floor(cy-span);y<=cy+span;y++)for(let x=Math.floor(cx-span);x<=cx+span;x++){
   const dx=x+.5-cx,dy=y+.5-cy,u=(dx*co+dy*si)/a,v=(-dx*si+dy*co)/b,q=u*u+v*v;if(q>=1.13)continue;
   const opacity=clamp((1.13-q)*2.8,0,1)*(.68+.16*(1-Math.abs(u))),vein=kind==='broad'?12*Math.exp(-v*v*18):8*Math.cos(u*2.7),j=k(x,y);field[j]=field[j]*(1-opacity)+(pigment+vein+10*v)*opacity;green[j]=green[j]*(1-opacity)+(115+r()*22+13*u)*opacity;
  }
 }
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){const i=k(x,y),warp=1.5*Math.sin(TAU*y/n*3)+.8*Math.sin(TAU*y/n*7),bark=130+18*Math.sin(TAU*(x+warp)*8/n)+15*Math.sin(TAU*(x+warp)*21/n)+8*Math.cos(TAU*(x*5+y*3)/n)+11*Math.cos(TAU*(x*4-y*2)/n);data.set([Math.round(clamp(field[i],52,228)),Math.round(clamp(green[i]+11*Math.sin(TAU*(x*9-y*4)/n),76,190)),Math.round(clamp(bark,65,194)),255],i*4);}
 return {size:n,data};
}
const once=(s,t)=>s.split(t).length===2;
export function patchAlpineSurfaceShader(shader,texture,kind){
 if(!['broad','pine'].includes(kind)||!once(shader.vertexShader,'#include <common>')||!once(shader.vertexShader,'#include <begin_vertex>')||!once(shader.fragmentShader,'#include <common>')||!once(shader.fragmentShader,'#include <color_fragment>'))return false;
 const scale=kind==='pine'?1.05:.75;
 shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nattribute float alpineFoliage;\nvarying vec3 vAlpineSurfaceP;\nvarying vec3 vAlpineSurfaceN;\nvarying float vAlpineFoliage;').replace('#include <begin_vertex>','#include <begin_vertex>\nvAlpineSurfaceP=position;\nvAlpineSurfaceN=normal;\nvAlpineFoliage=alpineFoliage;');
 shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nuniform sampler2D alpineSurface;\nvarying vec3 vAlpineSurfaceP;\nvarying vec3 vAlpineSurfaceN;\nvarying float vAlpineFoliage;').replace('#include <color_fragment>',`#include <color_fragment>
 vec3 alpineP=vAlpineSurfaceP*${scale.toFixed(2)};
 vec3 alpineW=pow(abs(normalize(vAlpineSurfaceN)),vec3(3.0)); alpineW/=max(.0001,alpineW.x+alpineW.y+alpineW.z);
 vec3 alpinePigment=texture2D(alpineSurface,alpineP.zy+vec2(.17,.43)).rgb*alpineW.x+texture2D(alpineSurface,alpineP.xz+vec2(.51,.23)).rgb*alpineW.y+texture2D(alpineSurface,alpineP.xy+vec2(.07,.79)).rgb*alpineW.z;
 // Mip filtering provides antialiasing. Fade chroma/contrast when a leaf
 // occupies <1px; near and proxy share identical local-space recipe.
 float alpineFoot=max(length(dFdx(alpineP)),length(dFdy(alpineP)));
 float alpineFine=1.0-smoothstep(.15,.80,alpineFoot);
 vec3 alpineLeaf=vec3(.42+alpinePigment.r*1.10,.42+alpinePigment.r*1.14,.36+alpinePigment.r*1.08)*(vec3(.90+alpinePigment.g*.20,.88+alpinePigment.g*.24,.92+alpinePigment.g*.16));
 vec3 alpineBark=vec3(.71+alpinePigment.b*.56);
 diffuseColor.rgb*=mix(vec3(1.0),mix(alpineBark,alpineLeaf,vAlpineFoliage),alpineFine);`);
 shader.uniforms.alpineSurface={value:texture};return true;
}
export function makeAlpineSurfaceMaterial(T,kind){const {size,data}=makeAlpineSurfacePixels(kind),texture=new T.DataTexture(data,size,size,T.RGBAFormat,T.UnsignedByteType);texture.wrapS=texture.wrapT=T.RepeatWrapping;texture.magFilter=T.LinearFilter;texture.minFilter=T.LinearMipmapLinearFilter;texture.generateMipmaps=true;texture.needsUpdate=true;const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.89});material.customProgramCacheKey=()=>`vride-alpine-surface-v1-${kind}`;material.onBeforeCompile=shader=>{material.userData.alpineSurfacePatched=patchAlpineSurfaceShader(shader,texture,kind);};return {material,texture};}
