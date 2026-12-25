// A material mask following the Alpine road. The texture describes the local
// geology only and never changes the road, terrain height or rider contact.
const ids=new Set(['stelvio-ai-climb','stelvio-ridge-continuation','stelvio-valley-return']);
const smooth=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);};
export function buildStelvioLimestoneMask(samples) {
 const groups=[];
 let group=null;
 for(const p of samples) {
  if(!ids.has(p.segmentId)||![p.x,p.z,p.segmentProgressMeters].every(Number.isFinite)){group=null;continue;}
  if(!group||group.id!==p.segmentId){group={id:p.segmentId,points:[p],end:p};groups.push(group);continue;}
  group.end=p;
  if(p.segmentProgressMeters-group.points.at(-1).segmentProgressMeters>=80)group.points.push(p);
 }
 // Include the end of each leg even when it falls between sample intervals.
 // The next group is separate so disconnected roads are never joined.
 for(const g of groups)if(g.end.segmentProgressMeters>g.points.at(-1).segmentProgressMeters)g.points.push(g.end);
 const edges=[];
 for(const g of groups)for(let i=1;i<g.points.length;i++)edges.push([g.points[i-1],g.points[i]]);
 if(!edges.length)return null;
 const step=24,reach=740;
 let minX=Infinity,minZ=Infinity,maxX=-Infinity,maxZ=-Infinity;
 for(const edge of edges)for(const p of edge){
  minX=Math.min(minX,p.x);minZ=Math.min(minZ,p.z);maxX=Math.max(maxX,p.x);maxZ=Math.max(maxZ,p.z);
 }
 minX=Math.floor((minX-reach)/step)*step;minZ=Math.floor((minZ-reach)/step)*step;
 maxX=Math.ceil((maxX+reach)/step)*step;maxZ=Math.ceil((maxZ+reach)/step)*step;
 const width=Math.round((maxX-minX)/step)+1,height=Math.round((maxZ-minZ)/step)+1;
 if(width>768||height>768)return null;
 const data=new Uint8Array(width*height);
 for(const [a,b] of edges) {
  const dx=b.x-a.x,dz=b.z-a.z,len2=dx*dx+dz*dz;
  if(len2<1e-8)continue;
  const x0=Math.max(0,Math.floor((Math.min(a.x,b.x)-reach-minX)/step));
  const x1=Math.min(width-1,Math.ceil((Math.max(a.x,b.x)+reach-minX)/step));
  const z0=Math.max(0,Math.floor((Math.min(a.z,b.z)-reach-minZ)/step));
  const z1=Math.min(height-1,Math.ceil((Math.max(a.z,b.z)+reach-minZ)/step));
  for(let z=z0;z<=z1;z++)for(let x=x0;x<=x1;x++){
   const px=minX+x*step-a.x,pz=minZ+z*step-a.z,t=Math.max(0,Math.min(1,(px*dx+pz*dz)/len2));
   const d=Math.hypot(px-dx*t,pz-dz*t),value=Math.round(255*(1-smooth(350,reach,d))),k=z*width+x;
   if(value>data[k])data[k]=value;
  }
 }
 return {data,width,height,minX,minZ,step};
}

const textures=new WeakMap();
export function patchStelvioLimestone(shader,THREE,mask) {
 const anchor='#include <roughnessmap_fragment>';
 if(!mask||!shader.fragmentShader.includes(anchor))return false;
 let texture=textures.get(mask);
 if(!texture){
  texture=new THREE.DataTexture(mask.data,mask.width,mask.height,THREE.RedFormat,THREE.UnsignedByteType);
  texture.minFilter=texture.magFilter=THREE.LinearFilter;texture.generateMipmaps=false;texture.needsUpdate=true;textures.set(mask,texture);
 }
 shader.uniforms.uStelvioLimestone={value:texture};
 shader.uniforms.uStelvioBounds={value:new THREE.Vector4(mask.minX,mask.minZ,mask.step*mask.width,mask.step*mask.height)};
 shader.fragmentShader='uniform sampler2D uStelvioLimestone;\nuniform vec4 uStelvioBounds;\n'+shader.fragmentShader.replace(anchor,`
  // The actual face slope keeps meadow and gentle shoulders unchanged.
  vec2 limestoneUv=(vTerrainWorld.xz-uStelvioBounds.xy+vec2(12.))/uStelvioBounds.zw;
  if(all(greaterThan(limestoneUv,vec2(0.)))&&all(lessThan(limestoneUv,vec2(1.)))){
   float localLimestone=texture2D(uStelvioLimestone,limestoneUv).r;
   vec3 faceNormal=normalize(vRockWallNormal);
   float bareFace=1.-smoothstep(.59,.88,abs(faceNormal.y));
   float stoneWeight=localLimestone*bareFace*.94;
   vec3 axes=pow(abs(faceNormal),vec3(3.));
   axes/=max(.001,dot(axes,vec3(1.)));
   vec3 coarseStone=texture2D(uRock,vTerrainWorld.zy*.038).rgb*axes.x
     +texture2D(uRock,vTerrainWorld.xz*.038).rgb*axes.y
     +texture2D(uRock,vTerrainWorld.xy*.038).rgb*axes.z;
   float stoneLuma=dot(mix(ridgeRead,coarseStone,.32),vec3(.2126,.7152,.0722));
   float fold=vTerrainWorld.y*.37+vTerrainWorld.x*.023-vTerrainWorld.z*.015
     +1.4*sin(vTerrainWorld.x*.016+vTerrainWorld.z*.009);
   float bedding=.5+.5*sin(fold)*(1.-smoothstep(.6,2.4,fwidth(fold)));
   vec3 limestone=vec3(.94,.99,1.04)*stoneLuma*(.87+.22*bedding);
   diffuseColor.rgb=mix(diffuseColor.rgb,limestone*mix(1.,vShade,uSunAmt),stoneWeight);
  }
  ${anchor}`);
 return true;
}
