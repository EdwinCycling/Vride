import {SELLA_ORTHO_ALBEDO as source} from './simulated-sella-ortho-albedo-source.mjs?v=1';
const O=source.originEPSG25832;
export const sourceSellaOrthoScope=(real,sim,world,xmas,detail=75)=>!!sim&&!world&&!xmas&&detail>=65&&real?.simulation?.region==='sellaronda'&&Array.isArray(real.terrainOriginEPSG25832)&&real.terrainOriginEPSG25832.length===2&&real.terrainOriginEPSG25832.every((v,i)=>Number.isFinite(v)&&Math.abs(v-O[i])<.001);
export async function makeSellaOrthoAlbedo(T){const texture=await new T.TextureLoader().loadAsync(new URL('./simulated-sella-ortho-albedo.png?v=1',import.meta.url).href);if(texture.image.width!==source.nx||texture.image.height!==source.nz){texture.dispose();throw Error('Incorrect official source albedo size');}texture.colorSpace=T.SRGBColorSpace;texture.flipY=false;texture.premultiplyAlpha=false;texture.wrapS=texture.wrapT=T.ClampToEdgeWrapping;texture.minFilter=texture.magFilter=T.LinearFilter;texture.generateMipmaps=false;texture.needsUpdate=true;return{texture,enabled:{value:1},bounds:new T.Vector4(...source.originLocalEdge,source.nx*source.stepM,source.nz*source.stepM)};}
const SOURCE_COVER_END='diffuseColor.rgb*=mix(vec3(1.),1./max(vColor.rgb,vec3(.35)),sellaCoverWeight*sellaBare*(1.-snowAmt)*.85);\n    #endif';
export function patchSellaOrthoAlbedo(s,layer){if(!layer?.texture||s.fragmentShader.includes('uSellaOrthoAlbedo')||!s.fragmentShader.includes(SOURCE_COVER_END))return false;s.uniforms.uSellaOrthoAlbedo={value:layer.texture};s.uniforms.uSellaOrthoBounds={value:layer.bounds};s.uniforms.uSellaOrthoEnabled=layer.enabled;
 s.fragmentShader='uniform sampler2D uSellaOrthoAlbedo;uniform vec4 uSellaOrthoBounds;uniform float uSellaOrthoEnabled;\n'+s.fragmentShader.replace(SOURCE_COVER_END,`${SOURCE_COVER_END}
    // Measured geographic low-frequency ground colour, original 3D terrain and lighting.
    // Near grass/rock texture, pavement, built land, source gaps and snow retain native shading.
    vec2 orthoUV=(vTerrainWorld.xz-uSellaOrthoBounds.xy)/uSellaOrthoBounds.zw;
    vec4 ortho=texture2D(uSellaOrthoAlbedo,orthoUV);
    float orthoMask=ortho.a*step(0.,min(orthoUV.x,orthoUV.y))*step(max(orthoUV.x,orthoUV.y),1.);
    float orthoWeight=uSellaOrthoEnabled*orthoMask*smoothstep(82.,200.,vTerrainDist)*(1.-smoothstep(.15,.80,snowAmt));
    if(orthoWeight>.001){
      float nativeGrain=clamp(sqrt(max(.01,dot(mix(gc,rc,rockAmt),vec3(.2126,.7152,.0722)))/.235),.77,1.22);
      float retainedGrain=mix(1.,nativeGrain,1.-smoothstep(220.,850.,vTerrainDist));
      vec3 sourceAlbedo=ortho.rgb*retainedGrain*mix(1.,vShade,uSunAmt);
      sourceAlbedo=mix(sourceAlbedo,uHazeCol*.86,.10*smoothstep(380.,2400.,vTerrainDist));
      diffuseColor.rgb=mix(diffuseColor.rgb,sourceAlbedo,orthoWeight*.96);
    }`);return true;}
export function sourceSellaOrthoStats(){const {knownAreaKm2,activeAreaKm2,activeCells,classStats,imageBytes,attribution}=source;return{knownAreaKm2,activeAreaKm2,activeCells,classStats,imageBytes,attribution,visualOnly:true,sourceTerrainMoved:false};}
