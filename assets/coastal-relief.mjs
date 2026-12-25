// Fictional west-coast dry dune terrain. A coarse-cell aligned replacement
// retains original terrain triangles at seams, roads, every wet footprint,
// then resolves a bounded low, irregular foredune crest at <=3.5m spacing.
import {coastalDuneRise} from './world-coast.js?v=6';
const sat=x=>Math.max(0,Math.min(1,x));
const smooth=(a,b,x)=>{const t=sat((x-a)/(b-a));return t*t*(3-2*t);};
const fall=(x,mean,width)=>Math.exp(-(((x-mean)/width)**2));
function dryRelief(x,z,base,edge,{coarseHeightAt,shore,nearest,water}){
 const inland=shore(x)-z;
 if(!Number.isFinite(inland+base)||base<.7||base>35||inland<34||inland>166||edge<1)return 0;
 const r=nearest(x,z,180);if(r&&r.kind!=='coast')return 0;
 const distance=r?.d??180;
 // At <=3.5 m spacing, even the furthest interpolated corner is inside 5m.
 // A 30m zero region holds the complete pavement, berm and all supports.
 if(distance<=30)return 0;
 if(water(x,z)||[[-8,0],[8,0],[0,-8],[0,8],[-5.7,-5.7],[5.7,-5.7],[-5.7,5.7],[5.7,5.7]].some(([dx,dz])=>water(x+dx,z+dz)))return 0;
 const p=[coarseHeightAt(x-3,z),coarseHeightAt(x+3,z),coarseHeightAt(x,z-3),coarseHeightAt(x,z+3)];
 if(!p.every(Number.isFinite))return 0;
 const slope=Math.hypot((p[1]-p[0])/6,(p[3]-p[2])/6);
 if(slope>.56)return 0;
 const phase=x*.014+Math.sin(x*.0064)*1.3,crest=58+10*Math.sin(x*.0109)+5*Math.cos(x*.023);
 const primary=fall(inland,crest,22),secondary=fall(inland,106+12*Math.sin(x*.009-.72),26);
 const lumps=(.65+.35*Math.sin(phase)**2),existing=sat(coastalDuneRise(x,inland,distance)/5.5);
 const envelope=smooth(34,53,inland)*(1-smooth(125,166,inland))*smooth(30,53,distance)*smooth(0,55,edge)*(1-smooth(.34,.56,slope));
 return Math.min(4.5,(primary*(3.25+1.25*lumps)+secondary*1.6)*(.74+.26*existing))*envelope;
}
export function buildCoastalReliefField({coarseGrid,coarseHeightAt,samples,shore,nearest,water=()=>false}){
 const {x0,z0,step:coarse,nx,nz}=coarseGrid;
 const rows=samples.filter(p=>p.segmentId==='coast-west'&&shore(p.x)-p.z>=55&&shore(p.x)-p.z<225);
 if(rows.length<2)return null;
 const shoreZ=rows.map(p=>shore(p.x)),minX=Math.floor((Math.min(...rows.map(p=>p.x))-140-x0)/coarse),maxX=Math.ceil((Math.max(...rows.map(p=>p.x))+140-x0)/coarse);
 const minZ=Math.floor((Math.min(...shoreZ)-210-z0)/coarse),maxZ=Math.ceil((Math.max(...shoreZ)+25-z0)/coarse);
 if(minX<0||minZ<0||maxX>nx||maxZ>nz)return null;
 const hole={minX,maxX,minZ,maxZ,x0:x0+minX*coarse,x1:x0+maxX*coarse,z0:z0+minZ*coarse,z1:z0+maxZ*coarse,contains:(i,j)=>i>=minX&&i<maxX&&j>=minZ&&j<maxZ};
 const div=Math.ceil(coarse/3.5),step=coarse/div,width=(maxX-minX)*div+1,height=(maxZ-minZ)*div+1;
 if(width*height>100000||width<2||height<2)return null;
 const heights=new Float32Array(width*height),deltas=new Float32Array(width*height);
 let changed=0,minRoad=Infinity,minInland=Infinity,maxRaise=0,maxDeltaGrade=0,maxTotalDeltaGrade=0;
 const opts={coarseHeightAt,shore,nearest,water};
 for(let j=0;j<height;j++)for(let i=0;i<width;i++){
  const k=j*width+i,x=hole.x0+i*step,z=hole.z0+j*step,base=coarseHeightAt(x,z),edge=Math.min(x-hole.x0,hole.x1-x,z-hole.z0,hole.z1-z);
  if(!Number.isFinite(base))return null;
  const delta=i===0||j===0||i===width-1||j===height-1?0:dryRelief(x,z,base,edge,opts);
  heights[k]=base;deltas[k]=delta;
 }
 // A conservative separable Lipschitz envelope rounds off every protected
 // footprint, including abrupt pond/foreign-road masks. Lower relief only,
 // never raise an excluded zero cell. Axis grade .23 -> total <= .326.
 const cap=.23*step;
 for(let j=0;j<height;j++){
  const row=j*width;
  for(let i=1;i<width;i++)deltas[row+i]=Math.min(deltas[row+i],deltas[row+i-1]+cap);
  for(let i=width-2;i>=0;i--)deltas[row+i]=Math.min(deltas[row+i],deltas[row+i+1]+cap);
 }
 for(let i=0;i<width;i++){
  for(let j=1;j<height;j++){const k=j*width+i;deltas[k]=Math.min(deltas[k],deltas[k-width]+cap);}
  for(let j=height-2;j>=0;j--){const k=j*width+i;deltas[k]=Math.min(deltas[k],deltas[k+width]+cap);}
 }
 for(let j=0;j<height;j++)for(let i=0;i<width;i++){
  const k=j*width+i,delta=deltas[k],x=hole.x0+i*step,z=hole.z0+j*step;
  heights[k]+=delta;
  if(delta>.001){changed++;minRoad=Math.min(minRoad,nearest(x,z,180)?.d??180);minInland=Math.min(minInland,shore(x)-z);maxRaise=Math.max(maxRaise,delta);}
  if(i)maxDeltaGrade=Math.max(maxDeltaGrade,Math.abs(deltas[k]-deltas[k-1])/step);
  if(j)maxDeltaGrade=Math.max(maxDeltaGrade,Math.abs(deltas[k]-deltas[k-width])/step);
  if(i&&j)maxTotalDeltaGrade=Math.max(maxTotalDeltaGrade,Math.hypot(deltas[k]-deltas[k-1],deltas[k]-deltas[k-width])/step);
 }
 const sampleAt=(field,x,z)=>{if(x<hole.x0||x>hole.x1||z<hole.z0||z>hole.z1)return null;const fx=(x-hole.x0)/step,fz=(z-hole.z0)/step,i=Math.min(width-2,Math.max(0,Math.floor(fx))),j=Math.min(height-2,Math.max(0,Math.floor(fz))),u=sat(fx-i),v=sat(fz-j),k=j*width+i,a=field[k],b=field[k+width],c=field[k+width+1],d=field[k+1];return u+v<=1?a+(d-a)*u+(b-a)*v:c+(b-c)*(1-u)+(d-c)*(1-v);};
 const heightAt=(x,z)=>sampleAt(heights,x,z),deltaAt=(x,z)=>sampleAt(deltas,x,z)??0;
 return {hole,width,height,step,div,heights,deltas,heightAt,deltaAt,audit:{fictional:true,changed,maxRaise,minRoad,minInland,maxDeltaGrade,maxTotalDeltaGrade,vertices:heights.length}};
}
export function buildCoastalReliefTerrain({THREE,coarseGrid,...opts}){
 const field=buildCoastalReliefField({coarseGrid,...opts});if(!field)return null;
 const {hole,width,height,step,heights,deltas,div}=field,n=heights.length,positions=new Float32Array(n*3),uv=new Float32Array(n*2),colors=new Float32Array(n*3),mix=new Float32Array(n*2),shade=new Float32Array(n),indices=new Uint32Array((width-1)*(height-1)*6);
 let pos=0;
 for(let j=0;j<height;j++)for(let i=0;i<width;i++){
  const k=j*width+i,x=hole.x0+i*step,z=hole.z0+j*step;positions.set([x,heights[k],z],k*3);uv.set([x/4,z/4],k*2);
  if(i<width-1&&j<height-1){indices.set([k,k+width,k+1,k+width,k+width+1,k+1],pos);pos+=6;}
 }
 const geometry=new THREE.BufferGeometry();for(const [name,data,size] of [['position',positions,3],['uv',uv,2],['color',colors,3],['aMix',mix,2],['aShade',shade,1]])geometry.setAttribute(name,new THREE.BufferAttribute(data,size));
 geometry.setIndex(new THREE.BufferAttribute(indices,1));geometry.computeVertexNormals();const nativeNormals=geometry.attributes.normal.array.slice();
 // Every fine triangle aligns with one original coarse triangle; interpolate
 // the same colors, baked shade and base normals, so untouched seams match.
 const W=coarseGrid.nx+1,source=new Int32Array(n*3),weights=new Float32Array(n*3),normalBlend=new Float32Array(n);
 for(let j=0;j<height;j++)for(let i=0;i<width;i++){
  const k=j*width+i,ix=Math.min(hole.maxX-1,hole.minX+Math.floor(i/div)),iz=Math.min(hole.maxZ-1,hole.minZ+Math.floor(j/div)),u=sat(i/div+hole.minX-ix),v=sat(j/div+hole.minZ-iz),a=iz*W+ix,b=a+W,c=b+1,d=a+1;
  if(u+v<=1){source.set([a,d,b],k*3);weights.set([1-u-v,u,v],k*3);}else{source.set([c,b,d],k*3);weights.set([u+v-1,1-u,1-v],k*3);}
  const local=Math.max(deltas[k],deltas[j*width+Math.max(0,i-1)],deltas[j*width+Math.min(width-1,i+1)],deltas[Math.max(0,j-1)*width+i],deltas[Math.min(height-1,j+1)*width+i]);
  normalBlend[k]=smooth(.002,.35,local)*smooth(0,12,Math.min(i,j,width-1-i,height-1-j)*step);
 }
 const normal=geometry.attributes.normal.array;
 function refresh(base){
  if(!base)return;const bc=base.attributes.color.array,bm=base.attributes.aMix.array,bs=base.attributes.aShade.array,bn=base.attributes.normal.array;
  for(let k=0;k<n;k++){
   let sh=0;const ca=[0,0,0],ma=[0,0],na=[0,0,0];
   for(let j=0;j<3;j++){const row=source[k*3+j],w=weights[k*3+j];sh+=bs[row]*w;for(let v=0;v<3;v++){ca[v]+=bc[row*3+v]*w;na[v]+=bn[row*3+v]*w;}for(let v=0;v<2;v++)ma[v]+=bm[row*2+v]*w;}
   colors.set(ca,k*3);shade[k]=sh;mix.set(ma,k*2);
   const blend=normalBlend[k],x=na[0]+(nativeNormals[k*3]-na[0])*blend,y=na[1]+(nativeNormals[k*3+1]-na[1])*blend,z=na[2]+(nativeNormals[k*3+2]-na[2])*blend,len=Math.hypot(x,y,z)||1;normal.set([x/len,y/len,z/len],k*3);
  }
  for(const name of ['color','aMix','aShade','normal'])geometry.attributes[name].needsUpdate=true;
 }
 return {...field,geometry,refresh,mount(parent,material,base){refresh(base);const mesh=new THREE.Mesh(geometry,material);mesh.name='Fictional west-coast dry dune relief';mesh.receiveShadow=true;mesh.castShadow=true;parent.add(mesh);return mesh;}};
}
