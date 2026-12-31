// Yorkshire-inspired irregular pasture tones, not surveyed hedge/wall positions.
// One deterministic colour/coverage map for the physical Herriot world. Purely
// a grass material treatment: no height, road, route, object, ownership changes.
import {HERRIOT_BOUNDS} from './james-herriot-terrain.mjs';
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
const smooth=(a,b,v)=>{const t=clamp((v-a)/(b-a));return t*t*(3-2*t);};
const mix=(a,b,t)=>a+(b-a)*t;
const PALETTE=[[91,157,117],[107,162,122],[96,146,109],[112,162,128],[124,150,119],[105,143,110],[99,154,117],[125,157,124]];
function hash(x,z,salt=0){let a=Math.imul(x|0,0x632be5ab)^Math.imul(z|0,0x85157af5)^Math.imul(salt,0x9e3779b1);a=Math.imul(a^(a>>>16),0x7feb352d);a=Math.imul(a^(a>>>15),0x846ca68b);return ((a^(a>>>16))>>>0)/4294967296;}
function parcel(x,z){
 // Long, irregular dales fields follow broad valley swells. Do not copy
 // generic Belgian crop rectangles or paint straight fake wall outlines.
 const u=(.94*x-.34*z+54*Math.sin(z*.0031)+19*Math.sin(x*.0051+z*.002))/158;
 const v=(.34*x+.94*z+42*Math.sin(x*.0027-.6)+9*Math.sin(z*.006))/88;
 const i=Math.floor(u),j=Math.floor(v);let best=Infinity,second=Infinity,ci=i,cj=j;
 for(let a=i-1;a<=i+1;a++)for(let b=j-1;b<=j+1;b++){
  const px=a+.5+(hash(a,b,1)-.5)*.84,pz=b+.5+(hash(a,b,2)-.5)*.84,d=(u-px)**2+(v-pz)**2;
  if(d<best){second=best;best=d;ci=a;cj=b;}else if(d<second)second=d;
 }
 const col=PALETTE[Math.min(PALETTE.length-1,Math.floor(hash(ci,cj,3)*PALETTE.length))],margin=smooth(0,.20,Math.sqrt(second)-Math.sqrt(best));
 return col.map((k,c)=>mix([108,146,115][c],k,.44+.56*margin));
}
function protectRoads(rgba,size,bounds,samples,innerMargin=8,outerMargin=25){
 const dx=(bounds.maxX-bounds.minX)/size,dz=(bounds.maxZ-bounds.minZ)/size;
 let covered=0;
 for(let k=1;k<samples.length;k++){
  const a=samples[k-1],b=samples[k];if(!a?.segmentId||a.segmentId!==b?.segmentId||![a.x,a.z,b.x,b.z].every(Number.isFinite))continue;
  const half=Math.max(2,Number(a.roadWidthMeters??6)/2,Number(b.roadWidthMeters??6)/2),outer=half+outerMargin,inner=half+innerMargin,abx=b.x-a.x,abz=b.z-a.z,ll=abx*abx+abz*abz;
  if(!Number.isFinite(half)||ll<.000001)continue;
  if(Math.max(a.x,b.x)+outer<bounds.minX||Math.min(a.x,b.x)-outer>bounds.maxX||Math.max(a.z,b.z)+outer<bounds.minZ||Math.min(a.z,b.z)-outer>bounds.maxZ)continue;
  const ix0=clamp(Math.floor((Math.min(a.x,b.x)-outer-bounds.minX)/dx),0,size-1),ix1=clamp(Math.floor((Math.max(a.x,b.x)+outer-bounds.minX)/dx),0,size-1),iz0=clamp(Math.floor((Math.min(a.z,b.z)-outer-bounds.minZ)/dz),0,size-1),iz1=clamp(Math.floor((Math.max(a.z,b.z)+outer-bounds.minZ)/dz),0,size-1);
  for(let z=iz0;z<=iz1;z++)for(let x=ix0;x<=ix1;x++){
   const wx=bounds.minX+(x+.5)*dx,wz=bounds.minZ+(z+.5)*dz,t=clamp(((wx-a.x)*abx+(wz-a.z)*abz)/ll),d=Math.hypot(wx-a.x-abx*t,wz-a.z-abz*t);
   if(d>=outer)continue;const q=4*(z*size+x)+3,old=rgba[q],m=Math.round(235*smooth(inner,outer,d));if(m<old){rgba[q]=m;covered++;}
  }
 }
 return covered;
}
function protectPads(rgba,size,bounds,pads){
 const dx=(bounds.maxX-bounds.minX)/size,dz=(bounds.maxZ-bounds.minZ)/size;let covered=0;
 for(const p of pads){
  if(![p.x,p.z,p.width,p.depth,p.yaw].every(Number.isFinite)||p.width<=0||p.depth<=0)continue;
  const c=Math.cos(p.yaw),s=Math.sin(p.yaw),radius=Math.hypot(p.width/2,p.depth/2)+18;
  const x0=clamp(Math.floor((p.x-radius-bounds.minX)/dx),0,size-1),x1=clamp(Math.floor((p.x+radius-bounds.minX)/dx),0,size-1),z0=clamp(Math.floor((p.z-radius-bounds.minZ)/dz),0,size-1),z1=clamp(Math.floor((p.z+radius-bounds.minZ)/dz),0,size-1);
  for(let z=z0;z<=z1;z++)for(let x=x0;x<=x1;x++){
   const wx=bounds.minX+(x+.5)*dx-p.x,wz=bounds.minZ+(z+.5)*dz-p.z,u=wx*c-wz*s,v=wx*s+wz*c;
   const d=Math.hypot(Math.max(0,Math.abs(u)-p.width/2),Math.max(0,Math.abs(v)-p.depth/2));
   const q=4*(z*size+x)+3,m=Math.round(235*smooth(6,18,d));if(m<rgba[q]){rgba[q]=m;covered++;}
  }
 }
 return covered;
}
export function buildHerriotPastureMosaic({bounds=HERRIOT_BOUNDS,size=512,samples=[],pads=[]}={}){
 if(![bounds.minX,bounds.maxX,bounds.minZ,bounds.maxZ].every(Number.isFinite)||bounds.minX>=bounds.maxX||bounds.minZ>=bounds.maxZ)throw new Error('Invalid pasture bounds');
 size=Math.max(64,Math.min(512,Math.round(Number(size)||512)));const rgba=new Uint8Array(size*size*4),dx=(bounds.maxX-bounds.minX)/size,dz=(bounds.maxZ-bounds.minZ)/size,fade=Math.min(420,(bounds.maxX-bounds.minX)*.14,(bounds.maxZ-bounds.minZ)*.14);
 for(let z=0;z<size;z++)for(let x=0;x<size;x++){
  const wx=bounds.minX+(x+.5)*dx,wz=bounds.minZ+(z+.5)*dz,edge=Math.min(wx-bounds.minX,bounds.maxX-wx,wz-bounds.minZ,bounds.maxZ-wz),q=4*(z*size+x),rgb=parcel(wx,wz),micro=(hash(x,z,88)-.5)*4;
  for(let c=0;c<3;c++)rgba[q+c]=Math.round(clamp(rgb[c]+micro,0,255));
  rgba[q+3]=Math.round(235*smooth(0,fade,edge));
 }
 const roadMaskWrites=protectRoads(rgba,size,bounds,samples);
 const padMaskWrites=protectPads(rgba,size,bounds,pads);return {rgba,size,bounds:{...bounds},roadMaskWrites,padMaskWrites};
}
// Min alpha at each mip preserves the physical road/pad exclusions at distance.
export function buildHerriotPastureMips({size,rgba}){
 if(size<1||(size&(size-1))!==0||rgba.length!==size*size*4)throw new Error('Invalid pasture mip source');
 const levels=[{data:rgba,width:size,height:size}];let n=size,src=rgba;
 while(n>1){
  const m=n/2,dst=new Uint8Array(m*m*4);
  for(let z=0;z<m;z++)for(let x=0;x<m;x++){
   const a=4*(2*z*n+2*x),b=a+4,c=a+4*n,d=c+4,q=4*(z*m+x);
   for(let k=0;k<3;k++)dst[q+k]=Math.round((src[a+k]+src[b+k]+src[c+k]+src[d+k])/4);
   dst[q+3]=Math.min(src[a+3],src[b+3],src[c+3],src[d+3]);
  }
  levels.push({data:dst,width:m,height:m});n=m;src=dst;
 }
 return levels;
}
// A 4m-texel independent proximity mask allows near pasture colour without
// extending the field over the actual road or historic paving. No geometry.
export function buildHerriotPastureProximityMask({bounds=HERRIOT_BOUNDS,samples=[],pads=[]}={}){
 const size=1024,rgba=new Uint8Array(size*size*4),data=new Uint8Array(size*size),dx=(bounds.maxX-bounds.minX)/size,dz=(bounds.maxZ-bounds.minZ)/size,fade=Math.min(420,(bounds.maxX-bounds.minX)*.14,(bounds.maxZ-bounds.minZ)*.14);
 for(let z=0;z<size;z++)for(let x=0;x<size;x++){
  const wx=bounds.minX+(x+.5)*dx,wz=bounds.minZ+(z+.5)*dz,edge=Math.min(wx-bounds.minX,bounds.maxX-wx,wz-bounds.minZ,bounds.maxZ-wz);
  rgba[4*(z*size+x)+3]=Math.round(235*smooth(0,fade,edge));
 }
 const roadMaskWrites=protectRoads(rgba,size,bounds,samples,4,14),padMaskWrites=protectPads(rgba,size,bounds,pads);
 for(let i=0;i<data.length;i++)data[i]=rgba[4*i+3];
 return {data,size,bounds:{...bounds},roadMaskWrites,padMaskWrites};
}
export function createHerriotPastureMosaicTexture(THREE,samples,pads){
 const begin=globalThis.performance?.now?.()??0,map=buildHerriotPastureMosaic({samples,pads}),tex=new THREE.DataTexture(map.rgba,map.size,map.size,THREE.RGBAFormat);
 tex.colorSpace=THREE.NoColorSpace;tex.wrapS=tex.wrapT=THREE.ClampToEdgeWrapping;tex.magFilter=THREE.LinearFilter;tex.minFilter=THREE.LinearMipmapLinearFilter;tex.mipmaps=buildHerriotPastureMips(map);tex.generateMipmaps=false;tex.anisotropy=4;tex.needsUpdate=true;
 const proximity=buildHerriotPastureProximityMask({samples,pads}),mask=new THREE.DataTexture(proximity.data,proximity.size,proximity.size,THREE.RedFormat);
 mask.colorSpace=THREE.NoColorSpace;mask.wrapS=mask.wrapT=THREE.ClampToEdgeWrapping;mask.magFilter=mask.minFilter=THREE.LinearFilter;mask.generateMipmaps=false;mask.needsUpdate=true;
 return {texture:tex,maskTexture:mask,bounds:map.bounds,audit:{bytes:tex.mipmaps.reduce((n,m)=>n+m.data.byteLength,0)+proximity.data.byteLength,proximityRoadMaskWrites:proximity.roadMaskWrites,proximityPadMaskWrites:proximity.padMaskWrites,roadMaskWrites:map.roadMaskWrites,padMaskWrites:map.padMaskWrites,ms:+((globalThis.performance?.now?.()??begin)-begin).toFixed(1)}};
}
// Production: filter parcel colour at its projected footprint, but sample the
// smooth, world-fixed road/lot alpha at level 0. Conservative min mips can
// otherwise expand the protected verge to entire fields at grazing angles.
// Blend chroma at the actual albedo stage, after vertex tint and scenic grass
// processing, preserving linear luminance + existing fine material texture.
export function patchHerriotPastureShader(shader,THREE,texture,bounds,enabled,{debugUniform=null,maskTexture=null}={}){
 const marker='#include <roughnessmap_fragment>',debugMarker='#include <dithering_fragment>';
 const source=shader.fragmentShader;
 if(!enabled||!texture||!bounds||source.includes('uHerriotPastureMap')||![marker,'varying vec3 vTerrainWorld','float rockAmt','float snowAmt','float desert'].every(m=>source.includes(m))||(debugUniform&&!source.includes(debugMarker)))return false;
 shader.uniforms.uHerriotPastureMap={value:texture};shader.uniforms.uHerriotPastureBounds={value:new THREE.Vector4(bounds.minX,bounds.minZ,bounds.maxX,bounds.maxZ)};
 if(maskTexture)shader.uniforms.uHerriotPastureMask={value:maskTexture};
 if(debugUniform)shader.uniforms.uHerriotPastureDebug=debugUniform;
 const insertion=`
    vec2 hFieldUV=(vTerrainWorld.xz-uHerriotPastureBounds.xy)/(uHerriotPastureBounds.zw-uHerriotPastureBounds.xy);
    vec3 hSurfaceAxis=cross(dFdx(vTerrainWorld),dFdy(vTerrainWorld));
    float hNormalY=abs(hSurfaceAxis.y)/max(length(hSurfaceAxis),.000001);
    vec2 hFieldClamped=clamp(hFieldUV,vec2(0.0),vec2(1.0));
    vec4 hField=texture2D(uHerriotPastureMap,hFieldClamped);
    ${maskTexture?'float hBaseAlpha=texture2D(uHerriotPastureMask,hFieldClamped).r;':`
    #if __VERSION__ >= 300
      float hBaseAlpha=texture2DLodEXT(uHerriotPastureMap,hFieldClamped,0.0).a;
    #else
      // WebGL1 fallback: negative fragment bias clamps to level 0 nearby.
      float hBaseAlpha=texture2D(uHerriotPastureMap,hFieldClamped,-8.0).a;
    #endif`}
    float hInside=step(0.0,hFieldUV.x)*step(0.0,hFieldUV.y)*(1.0-step(1.0,hFieldUV.x))*(1.0-step(1.0,hFieldUV.y));
    float hFieldSlope=smoothstep(.57,.90,hNormalY);
    float hLowerPasture=1.0-smoothstep(295.0,410.0,vTerrainWorld.y);
    float hDistanceFade=1.0-smoothstep(2600.0,3900.0,vTerrainDist);
    float hGrassMask=(1.0-smoothstep(.30,.58,max(vMix.x,rockAmt)))*(1.0-smoothstep(.12,.45,max(vMix.y,snowAmt)))*(1.0-desert);
    float hFieldPresence=hBaseAlpha*hFieldSlope*hLowerPasture*hDistanceFade*hInside*hGrassMask;
    // Keep fine-grain light/dark texture and physical shadow response. The
    // palette specifies chroma, not a second diffuse texture baked into ground.
    const vec3 hLumaWeights=vec3(.2126,.7152,.0722);
    vec3 hFieldChroma=hField.rgb/max(dot(hField.rgb,hLumaWeights),.001);
    vec3 hGroundTone=dot(diffuseColor.rgb,hLumaWeights)*hFieldChroma;
    diffuseColor.rgb=mix(diffuseColor.rgb,hGroundTone,.76*hFieldPresence${debugUniform?'*(1.0-step(5.5,uHerriotPastureDebug)*step(uHerriotPastureDebug,6.5))':''});
 `;
 let result=source.replace(marker,insertion+'\n '+marker);
 if(debugUniform)result=result.replace(debugMarker,`
    // Local synthetic trainer proof only. Override final displayed RGB so
    // these diagnostic masks are not confused with lighting, fog or tonemap.
    if(uHerriotPastureDebug>.5&&uHerriotPastureDebug<5.5){
      vec3 hDebug=vec3(hField.a);
      if(uHerriotPastureDebug>1.5)hDebug=vec3(hBaseAlpha);
      if(uHerriotPastureDebug>2.5)hDebug=vec3(hFieldSlope,hLowerPasture,hGrassMask);
      if(uHerriotPastureDebug>3.5)hDebug=vec3(hFieldPresence);
      if(uHerriotPastureDebug>4.5)hDebug=vec3(hInside);
      gl_FragColor=vec4(hDebug*hInside,1.0);
    }else if(uHerriotPastureDebug>6.5)gl_FragColor=vec4(hField.rgb*hInside,1.0);
    ${debugMarker}`);
 shader.fragmentShader='uniform sampler2D uHerriotPastureMap; uniform vec4 uHerriotPastureBounds;\n'+(maskTexture?'uniform sampler2D uHerriotPastureMask;\n':'')+(debugUniform?'uniform float uHerriotPastureDebug;\n':'')+result;
 return true;
}
// Instantiated only by the synthetic trainer route. This never changes scene
// geometry, material ownership, or placement. The debug control is a uniform,
// so same-camera comparisons do not recompile or reload the world.
export function createHerriotPastureQa({THREE,scene,camera,renderer,terrainMaterial,debugUniform,compile,pasture}){
 const isGround=o=>o.isMesh&&(o.material===terrainMaterial||o.userData.worldBaseTerrain||['Herriot terrain','Herriot Buttertubs summit source terrain','WORLD terrain detail patch'].includes(o.name));
 const active=mat=>{const program=renderer.properties.get(mat).currentProgram,uniforms=program?.getUniforms?.().map;return {uuid:mat.uuid,name:mat.name,program:program?.id??null,pastureActive:!!uniforms?.uHerriotPastureMap,debugActive:!!uniforms?.uHerriotPastureDebug};};
 const collect=()=>{const meshes=[];scene.traverseVisible(o=>{if(isGround(o))meshes.push(o);});return meshes;};
 return {setDebug(mode){if(!Number.isInteger(mode)||mode<0||mode>7)throw Error('Invalid pasture QA mode');debugUniform.value=mode;return mode;},
  inspect(){const mats=new Map();for(const mesh of collect()){let a=mats.get(mesh.material);if(!a){a={...active(mesh.material),visibleMeshes:0,meshNames:[]};mats.set(mesh.material,a);}a.visibleMeshes++;if(!a.meshNames.includes(mesh.name))a.meshNames.push(mesh.name);}
   return {debug:debugUniform.value,compile:{...compile},bounds:{...pasture.bounds},audit:{...pasture.audit},materials:[...mats.values()]};},
  probe(px,py){const canvas=renderer.domElement,w=canvas.clientWidth||canvas.width,h=canvas.clientHeight||canvas.height;if(![px,py].every(Number.isFinite)||px<0||py<0||px>w||py>h)throw Error('Invalid pasture QA pixel');
   scene.updateMatrixWorld(true);camera.updateMatrixWorld(true);const ray=new THREE.Raycaster();ray.setFromCamera(new THREE.Vector2(px/w*2-1,1-py/h*2),camera);const hit=ray.intersectObjects(collect(),false)[0];if(!hit)return null;const o=hit.object,g=o.geometry,pos=g.getAttribute('position'),mix=g.getAttribute('aMix'),col=g.getAttribute('color'),f=hit.face,local=o.worldToLocal(hit.point.clone());let attrs=null;
   if(f&&pos&&mix){const a=new THREE.Vector3().fromBufferAttribute(pos,f.a),b=new THREE.Vector3().fromBufferAttribute(pos,f.b),c=new THREE.Vector3().fromBufferAttribute(pos,f.c),v=THREE.Triangle.getBarycoord(local,a,b,c,new THREE.Vector3()),ids=[f.a,f.b,f.c],weights=[v.x,v.y,v.z],read=(attribute,k)=>attribute?ids.reduce((sum,id,i)=>sum+attribute.array[id*attribute.itemSize+k]*weights[i],0):null;attrs={aMix:[read(mix,0),read(mix,1)],color:[read(col,0),read(col,1),read(col,2)],normalY:Math.abs(f.normal.clone().transformDirection(o.matrixWorld).y)};}
   return {px,py,world:hit.point.toArray(),distance:hit.distance,mesh:o.name,attributes:attrs,material:active(o.material)};}
 };
}
