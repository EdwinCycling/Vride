// The native world grass atlas has five illustratively lit tufts and one dark
// photographed tuft in the bottom-right cell. Opaque pixel median linear Y
// .02893 vs .1848-.2054 on the other five cells. Keep all original atlas color
// shape, UV, alpha, density and grass positions, lift that cell's shadows only.
export const NATIVE_GRASS_PHOTO_GAIN=4.8;
// Standalone CC0 verge-grass.webp already has a 2.0/2.4/1.55 native tint.
// The smaller 2.6 lift gives median linear Y .180 instead of .080, near the
// illustrative atlas cells, without adding clipping or touching alpha.
export const NATIVE_STANDALONE_GRASS_PHOTO_GAIN=2.6;
export const nativeDarkGrassCell=([u,v])=>u>2/3&&v<.5;
const smooth=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);};
export const nativeGrassShadowGain=(rgb,gain=NATIVE_GRASS_PHOTO_GAIN)=>1+(gain-1)*(1-smooth(.04,.20,Math.max(...rgb)));
const shadowWeightGLSL='1.-smoothstep(.04,.20,max(diffuseColor.r,max(diffuseColor.g,diffuseColor.b)))';
export function nativeGrassRegionWeight(x,z){return Math.max(1-smooth(1540,1600,Math.max(Math.abs(x+4500),Math.abs(z+8000))),1-smooth(3040,3100,Math.max(Math.abs(x+11800),Math.abs(z+8200))));}
export function bindNativeGrassAtlasAlbedo(material){
 const prior=material.onBeforeCompile,key=material.customProgramCacheKey(),u={value:NATIVE_GRASS_PHOTO_GAIN};
 material.userData.nativeGrassPhotoGain=u;
 material.customProgramCacheKey=()=>key+'-native-grass-photo-shadow-v1';
 material.onBeforeCompile=function(shader,renderer){
  prior.call(this,shader,renderer);
  if(!shader.uniforms.uPlantAtlas||!shader.vertexShader.includes('#include <project_vertex>')||!shader.fragmentShader.includes('#include <map_fragment>'))throw Error('Native grass atlas albedo hook changed');
  shader.uniforms.uVrideGrassPhotoGain=u;
  shader.vertexShader='varying vec2 vVrideNativeGrassWorld;\n'+shader.vertexShader.replace('#include <project_vertex>',`vec4 vrideGrassPosition=vec4(transformed,1.);\n#ifdef USE_INSTANCING\n vrideGrassPosition=instanceMatrix*vrideGrassPosition;\n#endif\nvVrideNativeGrassWorld=(modelMatrix*vrideGrassPosition).xz;\n#include <project_vertex>`);
  shader.fragmentShader='uniform float uPlantAtlas; uniform float uVrideGrassPhotoGain; varying vec2 vVrideNativeGrassWorld;\n'+shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
    #ifdef USE_MAP
    if(uPlantAtlas>.5 && vMapUv.x>2./3. && vMapUv.y<.5){
      vec2 p=vVrideNativeGrassWorld;
      float alpine=1.-smoothstep(1540.,1600.,max(abs(p.x+4500.),abs(p.y+8000.)));
      float leck=1.-smoothstep(3040.,3100.,max(abs(p.x+11800.),abs(p.y+8200.)));
      float shadowOnly=${shadowWeightGLSL};
      diffuseColor.rgb*=1.+(uVrideGrassPhotoGain-1.)*shadowOnly*max(alpine,leck);
    }
    #endif`);
 };
 return u;
}

// Same measured low-luminance curve for a single verified photo texture, not
// an atlas. Caller owns the region/asset scope and retains its prior tint.
export function bindNativeStandaloneGrassPhotoAlbedo(material){
 const prior=material.onBeforeCompile,key=material.customProgramCacheKey(),u={value:NATIVE_STANDALONE_GRASS_PHOTO_GAIN};
 material.userData.nativeStandaloneGrassPhotoGain=u;
 material.customProgramCacheKey=()=>key+'-native-standalone-grass-photo-shadow-v1';
 material.onBeforeCompile=function(shader,renderer){
  prior.call(this,shader,renderer);
  if(!shader.fragmentShader.includes('#include <map_fragment>'))throw Error('Native standalone grass map hook changed');
  shader.uniforms.uVrideStandaloneGrassPhotoGain=u;
  shader.fragmentShader='uniform float uVrideStandaloneGrassPhotoGain;\n'+shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
    #ifdef USE_MAP
      float standaloneGrassShadowOnly=${shadowWeightGLSL};
      diffuseColor.rgb*=1.+(uVrideStandaloneGrassPhotoGain-1.)*standaloneGrassShadowOnly;
    #endif`);
 };
 return u;
}
