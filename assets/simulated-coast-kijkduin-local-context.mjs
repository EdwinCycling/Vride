import {COAST_KIJKDUIN_LOCAL_SOURCE as source,COAST_KIJKDUIN_LOCAL_TREE_ANCHORS as trees,COAST_KIJKDUIN_LOCAL_MASK_META as meta,COAST_KIJKDUIN_LOCAL_MASK_RLE as rle} from './simulated-coast-kijkduin-local-source.mjs';
import {planSimulatedCoastCity,mountSimulatedCoastCity} from './simulated-coast-city.mjs?v=4';
export const COAST_KIJKDUIN_LOCAL_ROUTE_IDS=Object.freeze(source.routeIds.slice());
export function createCoastKijkduinLocalSource(origin,id){
 return createCoastLocalSource(origin,id,source.routeIds,meta,rle);
}
export function createCoastLocalSource(origin,id,routeIds,meta,rle){
 const [E0,N0,E1,N1]=meta.boundsRD,W=meta.width,H=meta.height;
 if(!routeIds.includes(id)||!Array.isArray(origin)||origin.length!==2||!origin.every(Number.isFinite))return null;
 const packed=Uint8Array.from(atob(rle),x=>x.charCodeAt(0)),classes=new Uint8Array(W*H);let n=0;
 for(let i=0;i<packed.length;i+=2){if(!packed[i]||packed[i+1]>15||n+packed[i]>classes.length)throw Error('Invalid Kijkduin semantic mask');classes.fill(packed[i+1],n,n+packed[i]);n+=packed[i];}
 if(n!==classes.length)throw Error('Incomplete Kijkduin semantic mask');
 const atRD=(e,n)=>e<E0||e>=E1||n<N0||n>=N1?0:classes[(H-1-Math.floor(n-N0))*W+Math.floor(e-E0)],at=(x,z)=>atRD(x+origin[0],origin[1]-z);
 return{origin,id,classes,atRD,at,meta};
}
export function planCoastKijkduinLocalCity(args){
 if(!COAST_KIJKDUIN_LOCAL_ROUTE_IDS.includes(args.id))return null;
 // Same validated ten-metre centreline criterion as existing source-near towns;
 // measured actual cut/ground/foundation still mandatory, not a generic exception.
 return planSimulatedCoastCity({...args,sourceData:source,minimumRoadM:10});
}
export function mountCoastKijkduinLocalCity(T,scene,plan,document,opts={}){
 if(!plan)return null;
 return mountSimulatedCoastCity(T,scene,plan,document,{name:'Kijkduin BGT/AHN6 local context',regionalStyle:true,...opts});
}
// Deliberate visual-only layer: existing material recipes, actual normal and
// terrain cut mix, no separate mesh and no geometry/ride surface modifications.
export function createCoastKijkduinLocalMaterial(T,s){
 return createCoastLocalMaterial(T,s,'KijkduinLocal');
}
export function createCoastLocalMaterial(T,s,suffix){
 if(!s)return null;if(!['KijkduinLocal','ScheveningenLocal'].includes(suffix))throw Error('Unknown local coast material');const [E0,N0,E1,N1]=s.meta.boundsRD,W=s.meta.width,H=s.meta.height;const rgba=new Uint8Array(W*H*4);let paved=0;
 for(let i=0;i<s.classes.length;i++){const c=s.classes[i],k=c===9?0:c===7||c===8?1:c===10?2:-1;if(k>=0){rgba[4*i+k]=255;rgba[4*i+3]=255;paved++;}}
 const texture=new T.DataTexture(rgba,W,H,T.RGBAFormat,T.UnsignedByteType);texture.needsUpdate=true;texture.magFilter=T.LinearFilter;texture.minFilter=T.LinearMipmapLinearFilter;texture.generateMipmaps=true;texture.wrapS=texture.wrapT=T.ClampToEdgeWrapping;
 const rect=new T.Vector4(E0-s.origin[0],s.origin[1]-N1,E1-E0,N1-N0),enabled={value:1};
 function patch(shader){const token='rockAmt *= 1. - desert;';if(!shader.fragmentShader.includes(token))throw Error('Kijkduin local material hook missing');shader.uniforms['u'+suffix+'Ground']={value:texture};shader.uniforms['u'+suffix+'Rect']={value:rect};shader.uniforms['u'+suffix+'Enabled']=enabled;
 shader.fragmentShader=`uniform sampler2D u${suffix}Ground; uniform vec4 u${suffix}Rect; uniform float u${suffix}Enabled;\n`+shader.fragmentShader.replace(token,`{
 vec2 uvKL=(vTerrainWorld.xz-u${suffix}Rect.xy)/u${suffix}Rect.zw;
 if(u${suffix}Enabled>.5&&all(greaterThan(uvKL,vec2(0.)))&&all(lessThan(uvKL,vec2(1.)))){
  vec4 pavKL=texture2D(u${suffix}Ground,uvKL);vec2 edgeKL=min(uvKL,1.-uvKL)*u${suffix}Rect.zw;
  float flatKL=0.;
  #ifndef FLAT_SHADED
  flatKL=smoothstep(.96,.992,abs(inverseTransformDirection(normalize(vNormal),viewMatrix).y));
  #endif
  float wKL=pavKL.a*smoothstep(0.,8.,min(edgeKL.x,edgeKL.y))*(1.-smoothstep(.2,.65,vMix.x))*flatKL;
  if(wKL>.001){vec3 fracKL=pavKL.rgb/max(.001,pavKL.r+pavKL.g+pavKL.b),pcKL=vec3(.46,.45,.41)*fracKL.r+vec3(.31,.30,.29)*fracKL.g+vec3(.68,.61,.45)*fracKL.b;vec2 pKL=vTerrainWorld.xz;float grainKL=dot(texture2D(uSand,pKL*.67).rgb,vec3(.333));vec2 tileKL=pKL/vec2(.55,.38);tileKL.x+=.5*mod(floor(tileKL.y),2.);vec2 borderKL=min(fract(tileKL),1.-fract(tileKL));float seamKL=(1.-smoothstep(.025,.055,min(borderKL.x,borderKL.y)))*(1.-smoothstep(.08,.42,max(fwidth(tileKL.x),fwidth(tileKL.y))))*fracKL.r;pcKL*=(.87+.23*dot(texture2D(uSand,pKL*.072).rgb,vec3(.333)))*(.78+.36*grainKL)*(1.-.12*seamKL);gc=mix(gc,pcKL,wKL*.97);rockAmt*=1.-wKL;desert*=1.-wKL;}
 }
 }\n${token}`);}
 return {texture,patch,setEnabled(v){enabled.value=v?1:0;},dispose(){texture.dispose();},stats:{pavedM2:paved,pixels:W*H,bytes:rgba.length,routeChanged:false,visualOnly:true}};
}
export function planCoastKijkduinLocalTrees({source:s,nearest,ground,clearance,excluded=()=>false}){
 if(!s)return {trees:[],stats:{count:0}};
 const chosen=[],rejected={root:0,clearance:0,ground:0,overlap:0};
 for(const [e,n,height,width,id] of trees){const x=e-s.origin[0],z=s.origin[1]-n,r=width*Math.SQRT1_2,near=nearest(x,z,175);
  // 1 m source root squares; no assumed tree pits on pavers, no generic forest
  // override. Retained exact BGT anchors only where root ground is vegetated/yard.
  const allowed=[1,3,4,5,11,15];if(![[0,0],[-.35,-.35],[-.35,.35],[.35,-.35],[.35,.35]].every(([dx,dz])=>allowed.includes(s.at(x+dx,z+dz)))){rejected.root++;continue;}
  if(!near||near.d<3.5+r||!clearance(x,z,3.5)||excluded(x,z)){rejected.clearance++;continue;}
  let ok=true;for(let i=0;i<12;i++){const a=i*Math.PI/6,px=x+r*Math.cos(a),pz=z+r*Math.sin(a);if(!clearance(px,pz,3.5)||excluded(px,pz)||[0,6,12,13,14].includes(s.at(px,pz))){ok=false;break;}}
  if(!ok){rejected.clearance++;continue;}
  const y=ground(x,z),roots=[[0,0],[-.35,-.35],[-.35,.35],[.35,-.35],[.35,.35]].map(([dx,dz])=>ground(x+dx,z+dz)),slope=Math.hypot(ground(x+4,z)-ground(x-4,z),ground(x,z+4)-ground(x,z-4))/8;
  if(!roots.every(Number.isFinite)||y<.7||Math.max(...roots)-Math.min(...roots)>.35||slope>.68){rejected.ground++;continue;}
  if(chosen.some(t=>Math.hypot(t.x-x,t.z-z)<2)){rejected.overlap++;continue;}
  chosen.push({id,x,y,z,height,width,radius:r,rootClass:s.at(x,z),distanceM:near.d});
 }
 return {trees:chosen,stats:{count:chosen.length,rejected,sourceAnchors:trees.length,relativeHeightObserved:true,representativeCrownWidth:true}};
}

// Exactly the nine physically and visually reviewed source-anchor candidates.
// Remaining 17 research anchors never enter production scenery placement.
export const COAST_KIJKDUIN_APPROVED_TREE_IDS=Object.freeze([
 'G0518.5e0cd1eee14a47dd94b1362add76ca45','G0518.fcb8ea54dc33b4fae0402a0a313c2f1b','G0518.fcb8ea54dc34b4fae0402a0a313c2f1b','G0518.fcb8ea54df7ab4fae0402a0a313c2f1b','G0518.fcb8ea54df7bb4fae0402a0a313c2f1b','G0518.fcb8ea54df7db4fae0402a0a313c2f1b','G0518.fcb8ea54df7fb4fae0402a0a313c2f1b','G0518.fcb8ea54df82b4fae0402a0a313c2f1b','G0518.fcb8ea54df83b4fae0402a0a313c2f1b'
]);
export function planCoastKijkduinApprovedTrees(args){
 const result=planCoastKijkduinLocalTrees(args),ids=new Set(COAST_KIJKDUIN_APPROVED_TREE_IDS),trees=result.trees.filter(t=>ids.has(t.id));
 return {trees,stats:{...result.stats,count:trees.length,approvedSourceCount:ids.size,unapprovedHeld:result.trees.length-trees.length}};
}
