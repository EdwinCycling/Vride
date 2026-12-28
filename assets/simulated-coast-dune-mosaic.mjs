import {COAST_DUNE_MOSAIC_META as meta,COAST_DUNE_MOSAIC_RLE as rle} from './simulated-coast-dune-mosaic-source.mjs?v=1';
const [E0,N0,E1,N1]=meta.boundsRD;
export function decodeCoastDuneMosaic(){const packed=Uint8Array.from(atob(rle),c=>c.charCodeAt(0)),out=new Uint8Array(meta.width*meta.height);let n=0;for(let i=0;i<packed.length;i+=2){if(!packed[i]||packed[i+1]>3||n+packed[i]>out.length)throw Error('Invalid coastal dune ground mask');out.fill(packed[i+1],n,n+packed[i]);n+=packed[i];}if(n!==out.length)throw Error('Incomplete coastal dune ground mask');return out;}
export function coastDuneMosaicWeight(e,n,y){if(y<.5||y>29||e<=E0||e>=E1||n<=N0||n>=N1)return 0;const t=Math.min(1,Math.min(e-E0,E1-e,n-N0,N1-n)/32);return t*t*(3-2*t);}
export function createCoastDuneMosaic(T,origin){if(!Array.isArray(origin)||origin.length!==2||!origin.every(Number.isFinite))return null;
 const classes=decodeCoastDuneMosaic(),rgba=new Uint8Array(classes.length*4);for(let i=0;i<classes.length;i++){const c=classes[i];if(c){rgba[i*4+c-1]=255;rgba[i*4+3]=255;}}
 const texture=new T.DataTexture(rgba,meta.width,meta.height,T.RGBAFormat,T.UnsignedByteType);texture.needsUpdate=true;texture.magFilter=T.LinearFilter;texture.minFilter=T.LinearMipmapLinearFilter;texture.generateMipmaps=true;texture.wrapS=texture.wrapT=T.ClampToEdgeWrapping;
 const rect=new T.Vector4(E0-origin[0],origin[1]-N1,E1-E0,N1-N0),enabled={value:1};
 function atRD(e,n){if(e<E0||e>=E1||n<=N0||n>N1)return 0;const i=Math.min(meta.width-1,Math.floor((e-E0)/meta.stepM)),j=Math.min(meta.height-1,Math.floor((N1-n)/meta.stepM));return classes[j*meta.width+i];}
 function patch(shader){const start='float knownDune=smoothstep(.045,.15,vSimSand),bareDune=smoothstep(.50,.83,vSimSand);',end='gc=mix(gc,mix(duneCovered,duneBare,duneOpen),knownDune*.73);';const a=shader.fragmentShader.indexOf(start),b=shader.fragmentShader.indexOf(end);if(a<0||b<a)throw Error('Coast natural dune shader hook missing');
 const prior=shader.fragmentShader.slice(a,b+end.length);shader.uniforms.uDuneMosaic={value:texture};shader.uniforms.uDuneMosaicRect={value:rect};shader.uniforms.uDuneMosaicEnabled=enabled;
 // In the full-weight source region this replaces both old procedural dune
 // reads with one categorical lookup. Outside the box the existing shader runs.
 // At real source gaps and faded edges retain the exact original finish.
 const hook=`vec4 duneSource=vec4(0.);
    vec2 duneUV=(vTerrainWorld.xz-uDuneMosaicRect.xy)/uDuneMosaicRect.zw;
    if(uDuneMosaicEnabled>.5&&vTerrainWorld.y>=.5&&vTerrainWorld.y<=29.&&all(greaterThan(duneUV,vec2(0.)))&&all(lessThan(duneUV,vec2(1.)))){
      duneSource=texture2D(uDuneMosaic,duneUV);
      vec2 edgeDune=min(duneUV,1.-duneUV)*uDuneMosaicRect.zw;
      duneSource.a*=smoothstep(0.,32.,min(edgeDune.x,edgeDune.y));
    }
    float sourceDuneWeight=duneSource.a;
    if(sourceDuneWeight<.999){${prior}}
    if(sourceDuneWeight>.001){
      vec3 sourceDuneMix=duneSource.rgb/max(.001,duneSource.r+duneSource.g+duneSource.b);
      // Representative finish of mapped exposed pale sand, open marram
      // vegetation and closed dune cover; fine grain uses existing samples.
      vec3 sourceSand=mix(vec3(.50,.425,.28),vec3(.72,.64,.45),clamp(l2*1.35,0.,1.));
      vec3 sourceOpen=mix(vec3(.28,.335,.16),vec3(.43,.48,.23),clamp(l2*1.2,0.,1.));
      vec3 sourceClosed=mix(vec3(.18,.265,.105),vec3(.30,.39,.175),clamp(l2*1.2,0.,1.));
      vec3 duneFinish=(sourceSand*sourceDuneMix.r+sourceOpen*sourceDuneMix.g+sourceClosed*sourceDuneMix.b)*(.86+.25*dot(r1,vec3(.30,.58,.12)))*(.93+.15*l3);
      gc=mix(gc,duneFinish,sourceDuneWeight);
    }`;
 shader.fragmentShader='uniform sampler2D uDuneMosaic; uniform vec4 uDuneMosaicRect; uniform float uDuneMosaicEnabled;\n'+shader.fragmentShader.slice(0,a)+hook+shader.fragmentShader.slice(b+end.length);
 }
 return {patch,atRD,at:(x,z)=>atRD(x+origin[0],origin[1]-z),setEnabled:v=>{enabled.value=v?1:0;},stats:{...meta,visualOnly:true,terrainHeightChanged:false,routeChanged:false},texture,dispose:()=>texture.dispose()};
}
