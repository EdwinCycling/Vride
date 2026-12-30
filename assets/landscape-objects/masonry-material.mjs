// Shared representative masonry material. Existing Poly Haven CC0-1.0 maps;
// no source photograph copied and no geometry or physical footprint created.
export const MASONRY_MAPS=Object.freeze({diffuse:new URL('../ventoux-runtime/textures/old_stone_wall_03-diffuse.jpg',import.meta.url),normal:new URL('../ventoux-runtime/textures/old_stone_wall_03-normal.jpg',import.meta.url),metersPerTile:1.75});
export async function loadSharedMasonryMaps(T,loader=new T.TextureLoader()){
 let diffuse,normal;try{const result=await Promise.allSettled([loader.loadAsync(MASONRY_MAPS.diffuse.href),loader.loadAsync(MASONRY_MAPS.normal.href)]);diffuse=result[0].status==='fulfilled'?result[0].value:null;normal=result[1].status==='fulfilled'?result[1].value:null;if(!diffuse||!normal)throw Error('Shared masonry texture unavailable');for(const t of [diffuse,normal]){t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(1/MASONRY_MAPS.metersPerTile,1/MASONRY_MAPS.metersPerTile);t.anisotropy=4;}diffuse.colorSpace=T.SRGBColorSpace;normal.colorSpace=T.NoColorSpace;return {diffuse,normal,dispose(){diffuse.dispose();normal.dispose();}};}catch(error){diffuse?.dispose();normal?.dispose();throw error;}
}
// Planar facade UVs are existing local metre coordinates. The optional
// concrete surround follows the modeled (not surveyed) opening shape.
export function createSharedMasonryFacade(T,maps,{shape='none',span=0,height=0,rimWidth=0,concreteColor=0xa09d91,phase=[0,0]}={}){
 if(!maps?.diffuse||!maps?.normal)throw Error('Shared masonry maps required');
 const arch=shape==='arch'?1:0,mask=shape==='arch'||shape==='box'?1:0,uniforms={uMasonryArch:{value:arch},uMasonryMask:{value:mask},uMasonrySpan:{value:Math.max(.01,span*.5)},uMasonrySpring:{value:-.12-height*.48},uMasonryArchRise:{value:Math.max(.01,height*.48)},uMasonryRim:{value:Math.max(0,rimWidth)},uMasonryConcrete:{value:new T.Color(concreteColor)},uMasonryPhase:{value:new T.Vector2(...phase)}};
 const material=new T.MeshStandardMaterial({color:0xe5e8e4,map:maps.diffuse,normalMap:maps.normal,normalScale:new T.Vector2(.80,.80),roughness:.92,side:T.DoubleSide});material.name='Shared CC0 representative masonry facade';
 material.onBeforeCompile=shader=>{Object.assign(shader.uniforms,uniforms);shader.vertexShader='varying vec2 vMasonryMetres; uniform vec2 uMasonryPhase;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n vMasonryMetres=position.xy;').replace('#include <uv_vertex>','#include <uv_vertex>\n#ifdef USE_MAP\n vMapUv+=uMasonryPhase;\n#endif\n#ifdef USE_NORMALMAP\n vNormalMapUv+=uMasonryPhase;\n#endif');shader.fragmentShader=`varying vec2 vMasonryMetres;
uniform float uMasonryArch,uMasonryMask,uMasonrySpan,uMasonrySpring,uMasonryArchRise,uMasonryRim;
uniform vec3 uMasonryConcrete;
float masonryWeight(){if(uMasonryMask<.5||uMasonryRim<.001)return 1.;vec2 p=vMasonryMetres;float d=abs(p.x)-uMasonrySpan;if(uMasonryArch>.5){if(p.y>=uMasonrySpring)d=(length(vec2(p.x/uMasonrySpan,(p.y-uMasonrySpring)/uMasonryArchRise))-1.)*min(uMasonrySpan,uMasonryArchRise);}else d=max(d,p.y+.12);return smoothstep(uMasonryRim*.68,uMasonryRim,d);}
`+shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
 float masonryStone=masonryWeight();diffuseColor.rgb=mix(uMasonryConcrete,diffuseColor.rgb,masonryStone);`).replace('#include <normal_fragment_maps>',`vec3 masonryBaseNormal=normal;
 #include <normal_fragment_maps>
 normal=normalize(mix(masonryBaseNormal,normal,masonryStone));`);};
 material.customProgramCacheKey=()=> 'shared-cc0-masonry-facade-v1';material.userData={source:'Poly Haven old_stone_wall_03 CC0-1.0',metersPerTile:MASONRY_MAPS.metersPerTile,representative:true,shape,span,height,rimWidth,phase};return material;
}
