import {COAST_VERGE_PATH_META as meta,COAST_VERGE_PATH_RLE as rle} from './simulated-coast-verge-path-source.mjs?v=1';
const [E0,N0,E1,N1]=meta.boundsRD,STEP=meta.stepM,W=meta.width,H=meta.height;
const smooth=t=>{t=Math.min(1,Math.max(0,t));return t*t*(3-2*t);};
// Same real rendered normal and source north fade as the shader. Beyond the
// proven flat F13.3–13.5 corridor the coarse virtual cut does not support a path.
export function coastVergeRenderedWeight(n,worldNormalY){if(!Number.isFinite(n)||!Number.isFinite(worldNormalY))return 0;return smooth((454885-n)/25)*smooth((Math.abs(worldNormalY)-.96)/(.992-.96));}
export function createCoastVergePathSource(origin){if(!Array.isArray(origin)||origin.length!==2||!origin.every(Number.isFinite))return null;const p=Uint8Array.from(atob(rle),c=>c.charCodeAt(0)),classes=new Uint8Array(W*H);let n=0;for(let i=0;i<p.length;i+=2){if(!p[i]||p[i+1]>2||n+p[i]>classes.length)throw Error('Invalid public verge path source');classes.fill(p[i+1],n,n+p[i]);n+=p[i];}if(n!==classes.length)throw Error('Incomplete verge path source');
 const cell=(x,z)=>{const e=x+origin[0],n=origin[1]-z;if(e<E0||e>=E1||n<=N0||n>N1)return -1;return Math.min(H-1,Math.floor((N1-n)/STEP))*W+Math.min(W-1,Math.floor((e-E0)/STEP));};
 function at(x,z){const i=cell(x,z);return i<0?0:classes[i];}return{origin,at,classes,meta};}
export function createCoastVergePathMaterial(T,source){if(!source)return null;const rgba=new Uint8Array(W*H*4);for(let i=0;i<source.classes.length;i++){const c=source.classes[i];if(c===1||c===2){rgba[i*4+c-1]=255;rgba[i*4+3]=255;}}const texture=new T.DataTexture(rgba,W,H,T.RGBAFormat,T.UnsignedByteType);texture.needsUpdate=true;texture.magFilter=T.LinearFilter;texture.minFilter=T.LinearMipmapLinearFilter;texture.generateMipmaps=true;texture.wrapS=texture.wrapT=T.ClampToEdgeWrapping;const rect=new T.Vector4(E0-source.origin[0],source.origin[1]-N1,E1-E0,N1-N0),enabled={value:1};
 function patch(shader){const token='rockAmt *= 1. - desert;';if(!shader.fragmentShader.includes(token))throw Error('Coast path shader hook missing');shader.uniforms.uCoastSidePath={value:texture};shader.uniforms.uCoastSidePathRect={value:rect};shader.uniforms.uCoastSidePathEnabled=enabled;shader.fragmentShader='uniform sampler2D uCoastSidePath; uniform vec4 uCoastSidePathRect; uniform float uCoastSidePathEnabled;\n'+shader.fragmentShader.replace(token,`{
 vec2 sideUV=(vTerrainWorld.xz-uCoastSidePathRect.xy)/uCoastSidePathRect.zw;
 if(uCoastSidePathEnabled>.5&&all(greaterThan(sideUV,vec2(0.)))&&all(lessThan(sideUV,vec2(1.)))){
  vec4 path=texture2D(uCoastSidePath,sideUV);vec2 edge=min(sideUV,1.-sideUV)*uCoastSidePathRect.zw;
  // Use the actual rendered geometry normal, not only its coarse rock class.
  // Steep artificial cut banks must not look like a painted pedestrian path.
  float actualFlat=0.;
  #ifndef FLAT_SHADED
  actualFlat=smoothstep(.96,.992,abs(inverseTransformDirection(normalize(vNormal),viewMatrix).y));
  #endif
  float provenNorthFade=smoothstep(95.,120.,vTerrainWorld.z-uCoastSidePathRect.y);
  float weight=path.a*smoothstep(0.,8.,min(edge.x,edge.y))*(1.-smoothstep(.72,.99,vMix.x))*actualFlat*provenNorthFade;
  if(weight>.001){vec2 fractions=path.rg/max(.001,path.r+path.g);vec3 gravel=vec3(.49,.43,.32),sand=vec3(.65,.55,.37);vec3 tintPath=(gravel*fractions.x+sand*fractions.y)*(.74+.50*dot(r1,vec3(.30,.58,.12)))*(.92+.16*l3);gc=mix(gc,tintPath,weight*.96);}
 }
 }\n${token}`);}
 return{texture,patch,setEnabled:v=>{enabled.value=v?1:0;},dispose:()=>texture.dispose(),stats:{...meta,visualOnly:true,rideSurfaceChanged:false}};
}
