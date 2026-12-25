// Visual-only slate surface and gable UVs for the existing fictional Borderlands houses.
// The original roof triangles, footprint, height and building transforms are retained.
const SIZE=256,TILE=32,REPEAT_METERS=2.4;
const wrap=(x,n)=>(x%n+n)%n,clamp=x=>Math.max(0,Math.min(1,x));
function hash(x,y,k=0){let a=Math.imul(x+971,374761393)^Math.imul(y+613,668265263)^Math.imul(k+17,1274126177);a=Math.imul(a^(a>>>13),1274126177);return((a^(a>>>16))>>>0)/4294967295;}
export function makeBorderlandsSlatePixels(){
 const data=new Uint8Array(SIZE*SIZE*4);
 for(let y=0;y<SIZE;y++)for(let x=0;x<SIZE;x++){
  const row=Math.floor(y/TILE),ry=wrap(y,TILE),u=wrap(x+(row%2)*TILE/2,SIZE),column=Math.floor(u/TILE),rx=wrap(u,TILE);
  const tileTone=(hash(column,row,5)-.5)*22;
  const fine=(hash(x,y,3)-.5)*7,grain=(hash(Math.floor(rx/5),Math.floor(ry/4),column+row*8)-.5)*6;
  // Small lapped lower edges and staggered vertical joints. No oversized brick outline.
  const seam=(rx<2?25*(1-rx/2):0),lip=ry<2?34*(1-ry/2):ry===2?-6:0;
  const weather=(hash(column,row,19)-.5)*5*Math.sin(ry*.14);
  const tone=Math.round(Math.max(120,Math.min(255,235+tileTone+fine+grain+weather-seam-lip)));
  const offset=(y*SIZE+x)*4;data[offset]=tone;data[offset+1]=tone;data[offset+2]=Math.min(255,tone+2);data[offset+3]=255;
 }
 return {data,size:SIZE};
}
function slateTexture(T){
 const {data,size}=makeBorderlandsSlatePixels(),map=new T.DataTexture(data,size,size,T.RGBAFormat);
 map.name='Procedural Borderlands slate courses';map.colorSpace=T.SRGBColorSpace;
 map.wrapS=map.wrapT=T.RepeatWrapping;map.generateMipmaps=true;map.minFilter=T.LinearMipmapLinearFilter;map.magFilter=T.LinearFilter;map.anisotropy=4;map.needsUpdate=true;
 return map;
}
export function createBorderlandsSlateMaterial(T,tint,map=slateTexture(T)){
 const color=new T.Color(tint).lerp(new T.Color(0x9a9b98),.22);
 return new T.MeshStandardMaterial({name:'Borderlands weathered slate roof',color,map,bumpMap:map,bumpScale:.016,roughness:.89,metalness:0});
}
export function decorateBorderlandsRoof(T,original,{width,depth,height,wallHeight,hip=false}){
 if(![width,depth,height,wallHeight].every(v=>Number.isFinite(v)&&v>0))throw new RangeError('Roof dimensions must be positive');
 const geo=original.index?original.toNonIndexed():original.clone(),p=geo.attributes.position,arr=p.array;
 // The old hip has inward slope winding; correct only face orientation, not a single coordinate.
 if(hip)for(let i=0;i<p.count;i+=3){
  const ax=p.getX(i+1)-p.getX(i),az=p.getZ(i+1)-p.getZ(i),bx=p.getX(i+2)-p.getX(i),bz=p.getZ(i+2)-p.getZ(i);
  if(az*bx-ax*bz<0)for(let k=0;k<3;k++){const a=(i+1)*3+k,b=(i+2)*3+k,t=arr[a];arr[a]=arr[b];arr[b]=t;}
 }
 geo.computeVertexNormals();geo.clearGroups();const normal=geo.attributes.normal,uv=new Float32Array(p.count*2);
 const sideSlope=Math.hypot(width*.5,height),endSlope=Math.hypot(depth*.22,height);let groupStart=0,groupMaterial=-1;
 for(let i=0;i<p.count;i+=3){
  const nx=normal.getX(i),ny=normal.getY(i),nz=normal.getZ(i),gable=!hip&&Math.abs(ny)<.05&&Math.abs(nz)>.95,material=gable?1:0;
  if(material!==groupMaterial){if(groupMaterial>=0)geo.addGroup(groupStart,i-groupStart,groupMaterial);groupStart=i;groupMaterial=material;}
  for(let j=i;j<i+3;j++){
   const x=p.getX(j),y=p.getY(j),z=p.getZ(j);let u,v;
   if(gable){u=nz<0?.5-x:x+.5;v=1+y*height/wallHeight;}
   else if(ny<-.95){u=(x+.5)*width/REPEAT_METERS;v=(z+.5)*depth/REPEAT_METERS;}
   else if(Math.abs(nx)>=Math.abs(nz)){u=(z+.5)*depth/REPEAT_METERS;v=clamp(y)*sideSlope/REPEAT_METERS;}
   else {u=(x+.5)*width/REPEAT_METERS;v=clamp(y)*endSlope/REPEAT_METERS;}
   uv[j*2]=u;uv[j*2+1]=v;
  }
 }
 if(groupMaterial>=0)geo.addGroup(groupStart,p.count-groupStart,groupMaterial);
 geo.setAttribute('uv',new T.BufferAttribute(uv,2));geo.computeBoundingBox();geo.computeBoundingSphere();return geo;
}
