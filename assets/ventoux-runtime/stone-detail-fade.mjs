// Keep small stones legible near the rider without subpixel speckles on slopes.
// Terrain materials and continuous karst beds carry the detail beyond this range.
export function installStoneDetailFade(material,near,far,key){
  if(!(Number.isFinite(near)&&Number.isFinite(far)&&near>=0&&far>near))
    throw new RangeError('Ongeldig bereik voor kalksteendetail');
  const previous=material.onBeforeCompile;
  material.onBeforeCompile=shader=>{
    previous.call(material,shader);
    shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
        vec3 stoneCenter=(modelMatrix*instanceMatrix*vec4(0.,0.,0.,1.)).xyz;
        transformed*=1.-smoothstep(${near.toFixed(1)},${far.toFixed(1)},distance(cameraPosition,stoneCenter));
      #endif`);
    // Light reflected from the pale ground keeps tiny shaded faces from
    // becoming black pixels as they fall below the screen's resolution.
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>', `
      outgoingLight+=diffuseColor.rgb*vec3(.12,.115,.10);
      #include <opaque_fragment>`);
  };
  material.customProgramCacheKey=()=>key;
}
