import {makeRoadIndex} from './world-roadbed.js?v=11';
import {makeSimulatedTerrainAppearance} from './simulated-terrain-cut.mjs?v=2';
// Measured native .17 Flanders seam witness: the fine north rim at z4956.522
// and the coarse triangle around x9494.422. Never claim unrelated terrain cells.
const WITNESS={x:9494.422,z:4956.522},MAX_CORRECTION=5.5;
const smooth=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);};
// Planning only. A caller must mount the full two-cell replacement atomically
// with matching original parent cells omitted, and use heightAt for all contacts.
export function planFlandersNorthRimTransition({field,coarseHeightAt,coarseGrid,worldSamples,roadIndex=null,protectedAt=()=>false}){
 const {x0:gx,z0:gz,step,nx,nz}=coarseGrid,hole=field?.hole;
 if(!hole||!Number.isFinite(step)||Math.abs(step-65.2174)>.1||Math.abs(hole.z0-WITNESS.z)>.1)return null;
 const col=Math.floor((WITNESS.x-gx)/step),row=hole.minZ-1;
 if(col<0||col+2>nx||row<0||row+1>nz||col<hole.minX||col+2>hole.maxX)return null;
 const x0=gx+col*step,x1=x0+2*step,z0=gz+row*step,z1=hole.z0,eps=1;
 if(Math.abs(x0-9456.5217)>.1||Math.abs(x1-9586.9565)>.1||Math.abs(z0-4891.3043)>.1)return null;
 const slopes=x=>{const edge=coarseHeightAt(x,z1),outside=coarseHeightAt(x,z1-eps),inside=field.heightAt(x,z1+eps),fineEdge=field.heightAt(x,z1);
  return [edge,outside,inside,fineEdge].every(Number.isFinite)&&Math.abs(edge-fineEdge)<.015?{outside:(outside-edge)/eps,inside:(fineEdge-inside)/eps}:null;};
 const witness=slopes(WITNESS.x);if(!witness||witness.outside-witness.inside<.25||witness.outside-witness.inside>.85)return null;
 const div=Math.ceil(step/3.5),spacing=step/div,gxN=2*div,gzN=div,W=gxN+1,heights=new Float32Array(W*(gzN+1)),base=new Float32Array(heights.length),roads=roadIndex??makeRoadIndex(worldSamples),guard=14+Math.SQRT2*spacing;
 let changed=0,maxDelta=0,minRoadDistance=Infinity,protectedCount=0;const witnesses=[];
 for(let j=0;j<=gzN;j++)for(let i=0;i<=gxN;i++){
  const k=j*W+i,x=x0+i*spacing,z=z0+j*spacing,b=coarseHeightAt(x,z);if(!Number.isFinite(b))return null;
  base[k]=b;let correction=0;const d=z1-z,v=d/step,s=slopes(x),road=roads.nearest(x,z,110),roadD=road?.d??Infinity;
  if(i>0&&i<gxN&&j>0&&j<gzN&&s&&s.outside-s.inside>.15&&s.outside-s.inside<=.85&&!protectedAt(x,z,spacing*Math.SQRT2)){
    const lateral=smooth(0,18,Math.min(x-x0,x1-x)),roadWeight=smooth(guard,guard+7,roadD);
    correction=Math.min(MAX_CORRECTION,(s.outside-s.inside)*d*(1-v)**2)*lateral*roadWeight;
  }
  if(roadD<=guard)protectedCount++;
  heights[k]=b-correction;
  if(correction>.001){changed++;maxDelta=Math.max(maxDelta,correction);minRoadDistance=Math.min(minRoadDistance,roadD);}
 }
 if(!changed)return null;
 const heightAt=(x,z)=>{
  // Rendered Float32 X/Z vertices can round by a fraction of a millimetre outside the analytic perimeter.
  const eps=.001;if(x<x0-eps||x>x1+eps||z<z0-eps||z>z1+eps)return null;const fx=Math.max(0,Math.min(gxN,(x-x0)/spacing)),fz=Math.max(0,Math.min(gzN,(z-z0)/spacing)),i=Math.min(gxN-1,Math.floor(fx)),j=Math.min(gzN-1,Math.floor(fz)),u=fx-i,v=fz-j,k=j*W+i,a=heights[k],b=heights[k+W],c=heights[k+W+1],d=heights[k+1];return u+v<=1?a+(d-a)*u+(b-a)*v:c+(b-c)*(1-u)+(d-c)*(1-v);};
 for(const [x,z] of [[9494.422,4955.643],[9496.812,4954.700],[9498.8,4953.915],[9488.299,4955.751],[9485.474,4953.919],[9479.841,4952.406]])witnesses.push({x,z,before:coarseHeightAt(x,z),after:heightAt(x,z),roadDistance:roads.nearest(x,z,110)?.d??Infinity});
 return {x0,x1,z0,z1,col,row,W,gx:gxN,gz:gzN,spacing,heights,base,heightAt,contains:(i,j)=>j===row&&i>=col&&i<col+2,audit:{source:'native .17 north rim witness',cells:2,changed,maxDelta,minRoadDistance,protectedCount,guard,witnessSlope:witness,witnesses}};
}

// Create the complete physical owner before the renderer omits either parent
// cell. No duplicate plane; this exact mesh is also sampled by heightAt.
export function createFlandersNorthRimMesh(T,plan){
 const {gx,gz,W,spacing,heights,x0,z0}=plan,n=heights.length,pos=new Float32Array(n*3),uv=new Float32Array(n*2),color=new Float32Array(n*3),mix=new Float32Array(n*2),shade=new Float32Array(n),idx=[];
 for(let j=0;j<=gz;j++)for(let i=0;i<=gx;i++){const k=j*W+i,x=x0+i*spacing,z=z0+j*spacing;pos.set([x,heights[k],z],k*3);uv.set([x/4,z/4],k*2);color.set([.9,.98,.72],k*3);shade[k]=1;if(i<gx&&j<gz)idx.push(k,k+W,k+1,k+W,k+W+1,k+1);}
 const g=new T.BufferGeometry();for(const [name,data,size] of [['position',pos,3],['uv',uv,2],['color',color,3],['aMix',mix,2],['aShade',shade,1]])g.setAttribute(name,new T.BufferAttribute(data,size));g.setIndex(idx);g.computeVertexNormals();
 return {geometry:g,mount(scene,material,source,grid,fineMesh,fineField){
  // Transfer the exact triangle appearance at the outer parent boundary, and
  // the existing fine owner's first row at the inner joint. Normals retain
  // actual new surface geometry except a short seam blend, not fake grading.
  const sample=source?makeSimulatedTerrainAppearance(source,grid):null,a=new Float32Array(10),p=g.attributes.position,fg=fineMesh?.geometry?.attributes,fn=fineField?.W;
  if(sample&&fg&&fn){const nn=new T.Vector3(),fineN=new T.Vector3(),coarseN=new T.Vector3(),baseN=new T.Vector3();
   for(let k=0;k<p.count;k++){
    const x=p.getX(k),z=p.getZ(k),d=plan.z1-z,l=Math.min(x-plan.x0,plan.x1-x),w=(1-smooth(0,32,d))*smooth(0,18,l);sample(x,z,a);
    const f=Math.max(0,Math.min(fn-1,(x-fineField.hole.x0)/fineField.step)),i=Math.min(fn-2,Math.floor(f)),u=f-i;
    for(const [name,off] of [['color',0],['aMix',3],['aShade',5]]){const dst=g.attributes[name],src=fg[name];for(let j=0;j<dst.itemSize;j++){const v=src.array[i*src.itemSize+j]*(1-u)+src.array[(i+1)*src.itemSize+j]*u;dst.array[k*dst.itemSize+j]=a[off+j]+(v-a[off+j])*w;}}
    baseN.fromBufferAttribute(g.attributes.normal,k);coarseN.set(a[7],a[8],a[9]).normalize();fineN.fromBufferAttribute(fg.normal,i).lerp(nn.fromBufferAttribute(fg.normal,i+1),u).normalize();
    const outer=1-smooth(0,12,Math.min(l,z-plan.z0)),inner=(1-smooth(0,12,d))*smooth(0,18,l);
    baseN.lerp(coarseN,Math.max(0,Math.min(1,outer))).lerp(fineN,Math.max(0,Math.min(1,inner))).normalize();g.attributes.normal.setXYZ(k,baseN.x,baseN.y,baseN.z);
   }
   for(const name of ['color','aMix','aShade','normal'])g.attributes[name].needsUpdate=true;
  }
  const mesh=new T.Mesh(g,material);mesh.name='Flanders north rim transition collar';mesh.receiveShadow=true;scene.add(mesh);return mesh;
 }};
}