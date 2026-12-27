import {COAST_PROMENADE_META as meta,COAST_PROMENADE_RLE as rle} from './simulated-coast-promenade-source.mjs';
const [E0,N0,E1,N1]=meta.boundsRD;
export function decodeCoastPromenade(){const packed=Uint8Array.from(atob(rle),c=>c.charCodeAt(0)),out=new Uint8Array(meta.width*meta.height);let n=0;for(let i=0;i<packed.length;i+=2){if(!packed[i]||packed[i+1]>3||n+packed[i]>out.length)throw Error('Invalid BGT promenade material mask');out.fill(packed[i+1],n,n+packed[i]);n+=packed[i];}if(n!==out.length)throw Error('Incomplete BGT promenade material mask');return out;}
export function createCoastPromenadeMaterial(THREE,origin){if(!Array.isArray(origin)||origin.length!==2||!origin.every(Number.isFinite))return null;const classes=decodeCoastPromenade(),rgba=new Uint8Array(classes.length*4);for(let i=0;i<classes.length;i++){const c=classes[i];if(c){rgba[i*4+c-1]=255;rgba[i*4+3]=255;}}
 const texture=new THREE.DataTexture(rgba,meta.width,meta.height,THREE.RGBAFormat,THREE.UnsignedByteType);texture.needsUpdate=true;texture.magFilter=THREE.LinearFilter;texture.minFilter=THREE.LinearMipmapLinearFilter;texture.generateMipmaps=true;texture.wrapS=texture.wrapT=THREE.ClampToEdgeWrapping;const rect=new THREE.Vector4(E0-origin[0],origin[1]-N1,E1-E0,N1-N0),enabled={value:1};
 function atRD(e,n){if(e<E0||e>=E1||n<=N0||n>N1)return 0;const i=Math.min(meta.width-1,Math.floor((e-E0)/meta.stepM)),j=Math.min(meta.height-1,Math.floor((N1-n)/meta.stepM));return classes[j*meta.width+i];}
 function patch(shader){shader.uniforms.uCoastPaved={value:texture};shader.uniforms.uCoastPavedRect={value:rect};shader.uniforms.uCoastPavedEnabled=enabled;shader.fragmentShader='uniform sampler2D uCoastPaved; uniform vec4 uCoastPavedRect; uniform float uCoastPavedEnabled;\n'+shader.fragmentShader;const token='rockAmt *= 1. - desert;';if(!shader.fragmentShader.includes(token))throw Error('Coast promenade terrain shader hook missing');shader.fragmentShader=shader.fragmentShader.replace(token,`
    vec2 pavedUV=(vTerrainWorld.xz-uCoastPavedRect.xy)/uCoastPavedRect.zw;
    if(uCoastPavedEnabled>.5&&pavedUV.x>=0.&&pavedUV.x<=1.&&pavedUV.y>=0.&&pavedUV.y<=1.){
      vec4 paved=texture2D(uCoastPaved,pavedUV);
      float pavedWeight=paved.a*(1.-smoothstep(.20,.65,vMix.x));
      if(pavedWeight>.001){
        vec3 weights=paved.rgb/max(.001,paved.r+paved.g+paved.b);
        vec3 concrete=vec3(.46,.45,.41),cycle=vec3(.50,.31,.25),asphalt=vec3(.31,.30,.29);
        vec3 pavedColor=concrete*weights.r+cycle*weights.g+asphalt*weights.b;
        vec2 p=vTerrainWorld.xz;float gravel=dot(texture2D(uSand,p*.67).rgb,vec3(.333));
        float coarse=.87+.23*dot(texture2D(uSand,p*.072).rgb,vec3(.333));
        vec2 tiles=p/vec2(.55,.38);tiles.x+=.5*mod(floor(tiles.y),2.);
        vec2 edge=min(fract(tiles),1.-fract(tiles));float seam=1.-smoothstep(.025,.055,min(edge.x,edge.y));
        seam*=(1.-smoothstep(.08,.42,max(fwidth(tiles.x),fwidth(tiles.y))))*weights.r;
        pavedColor*=coarse*(.78+.36*gravel)*(1.-.12*seam);
        gc=mix(gc,pavedColor,pavedWeight*.97);rockAmt*=1.-pavedWeight;desert*=1.-pavedWeight;
      }
    }
    ${token}`);}
 return {patch,atRD,at:(x,z)=>atRD(x+origin[0],origin[1]-z),setEnabled:v=>{enabled.value=v?1:0;},stats:{...meta,representativeMaterial:true,visualOnly:true,terrainHeightChanged:false,routeChanged:false},texture,dispose:()=>texture.dispose()};
}
