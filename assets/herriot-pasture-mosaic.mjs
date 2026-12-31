// Yorkshire-inspired irregular pasture tones, not surveyed hedge/wall positions.
// One deterministic colour/coverage map for the physical Herriot world. Purely
// a grass material treatment: no height, road, route, object, ownership changes.
import {HERRIOT_BOUNDS} from './james-herriot-terrain.mjs';
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
const smooth=(a,b,v)=>{const t=clamp((v-a)/(b-a));return t*t*(3-2*t);};
const mix=(a,b,t)=>a+(b-a)*t;
const PALETTE=[[107,149,122],[122,147,119],[112,140,112],[126,155,128],[137,148,122],[113,136,111],[121,143,121],[140,150,125]];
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
 return col.map((k,c)=>mix([116,134,115][c],k,.44+.56*margin));
}
function protectRoads(rgba,size,bounds,samples){
 const dx=(bounds.maxX-bounds.minX)/size,dz=(bounds.maxZ-bounds.minZ)/size;
 let covered=0;
 for(let k=1;k<samples.length;k++){
  const a=samples[k-1],b=samples[k];if(!a?.segmentId||a.segmentId!==b?.segmentId||![a.x,a.z,b.x,b.z].every(Number.isFinite))continue;
  const half=Math.max(2,Number(a.roadWidthMeters??6)/2,Number(b.roadWidthMeters??6)/2),outer=half+25,inner=half+8,abx=b.x-a.x,abz=b.z-a.z,ll=abx*abx+abz*abz;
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
export function createHerriotPastureMosaicTexture(THREE,samples,pads){
 const begin=globalThis.performance?.now?.()??0,map=buildHerriotPastureMosaic({samples,pads}),tex=new THREE.DataTexture(map.rgba,map.size,map.size,THREE.RGBAFormat);
 tex.colorSpace=THREE.NoColorSpace;tex.wrapS=tex.wrapT=THREE.ClampToEdgeWrapping;tex.magFilter=THREE.LinearFilter;tex.minFilter=THREE.LinearMipmapLinearFilter;tex.mipmaps=buildHerriotPastureMips(map);tex.generateMipmaps=false;tex.anisotropy=4;tex.needsUpdate=true;
 return {texture:tex,bounds:map.bounds,audit:{bytes:tex.mipmaps.reduce((n,m)=>n+m.data.byteLength,0),roadMaskWrites:map.roadMaskWrites,padMaskWrites:map.padMaskWrites,ms:+((globalThis.performance?.now?.()??begin)-begin).toFixed(1)}};
}
export function patchHerriotPastureShader(shader,THREE,texture,bounds,enabled){
 const target='    gc *= 0.91 + 0.18 * l3;';
 const marker='gc *= 0.91 + 0.18 * l3;';
 if(!enabled||!texture||!bounds||shader.fragmentShader.includes('uHerriotPastureMap')||!shader.fragmentShader.includes(marker))return false;
 shader.uniforms.uHerriotPastureMap={value:texture};shader.uniforms.uHerriotPastureBounds={value:new THREE.Vector4(bounds.minX,bounds.minZ,bounds.maxX,bounds.maxZ)};
 const insertion=`
  {
    vec2 hFieldUV=(vTerrainWorld.xz-uHerriotPastureBounds.xy)/(uHerriotPastureBounds.zw-uHerriotPastureBounds.xy);
    vec3 hFieldNormal=normalize(cross(dFdx(vTerrainWorld),dFdy(vTerrainWorld)));
    vec4 hField=texture2D(uHerriotPastureMap,clamp(hFieldUV,vec2(0.0),vec2(1.0)));
    float inside=step(0.0,hFieldUV.x)*step(0.0,hFieldUV.y)*(1.0-step(1.0,hFieldUV.x))*(1.0-step(1.0,hFieldUV.y));
    float fieldSlope=smoothstep(.57,.90,abs(hFieldNormal.y));
    float lowerPasture=1.0-smoothstep(250.0,345.0,vTerrainWorld.y);
    float distanceFade=1.0-smoothstep(2600.0,3900.0,vTerrainDist);
    float grassMask=(1.0-smoothstep(.30,.58,vMix.x))*(1.0-smoothstep(.12,.45,vMix.y));
    float fieldPresence=hField.a*fieldSlope*lowerPasture*distanceFade*inside*grassMask;
    gc *= mix(vec3(1.0),hField.rgb*(255.0/128.0),.74*fieldPresence);
  }`;
 shader.fragmentShader='uniform sampler2D uHerriotPastureMap; uniform vec4 uHerriotPastureBounds;\n'+shader.fragmentShader.replace(shader.fragmentShader.includes(target)?target:marker,m=>m+insertion);
 return true;
}
