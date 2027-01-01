import {makeRoadIndex} from '../world-roadbed.js?v=11';
// Synthetic world-map ground only. Native Swiss samples and the authored road
// are never overwritten. The same triangulated patch answers meshH and renders.
export const ALBULA_CONNECTOR_GROUND_ID='albula-world-approach';
const smooth=(a,b,x)=>{const u=Math.max(0,Math.min(1,(x-a)/(b-a)));return u*u*(3-2*u);};
const key=(i,j)=>i+','+j;
export function planAlbulaConnectorGround({samples,grid,baseHeight,protectedCell=()=>false,
  reach=200,fineStep=4,clearance=.28}){
 const source=samples.filter(p=>p.segmentId===ALBULA_CONNECTOR_GROUND_ID);
 if(source.length<2||!grid||typeof baseHeight!=='function')return null;
 const {x0,z0,step,nx,nz}=grid,sub=Math.ceil(step/fineStep),fine=step/sub,W=sub+1;
 if(!(step>0&&sub>0&&Number.isFinite(reach)))return null;
 const sourceIndex=makeRoadIndex(source).memoizedNearestQueries(),foreignIndex=makeRoadIndex(samples.filter(p=>p.segmentId!==ALBULA_CONNECTOR_GROUND_ID));
 const cells=new Map(),halo=reach+step*Math.SQRT2;
 for(const p of source){const i0=Math.max(0,Math.floor((p.x-halo-x0)/step)),i1=Math.min(nx-1,Math.floor((p.x+halo-x0)/step));
 const j0=Math.max(0,Math.floor((p.z-halo-z0)/step)),j1=Math.min(nz-1,Math.floor((p.z+halo-z0)/step));
 for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++){const k=key(i,j);if(cells.has(k)||protectedCell(i,j))continue;
  const cx=x0+(i+.5)*step,cz=z0+(j+.5)*step;
  if(sourceIndex.nearest(cx,cz,reach+step*.72))cells.set(k,{i,j,heights:null});
 }}
 const contains=(i,j)=>cells.has(key(i,j)),bounds={x0:Infinity,x1:-Infinity,z0:Infinity,z1:-Infinity};
 let maxAdjustment=0,vertices=0;
 for(const c of cells.values()){
  const {i,j}=c,ox=x0+i*step,oz=z0+j*step,heights=new Float32Array(W*W);

  bounds.x0=Math.min(bounds.x0,ox);bounds.z0=Math.min(bounds.z0,oz);bounds.x1=Math.max(bounds.x1,ox+step);bounds.z1=Math.max(bounds.z1,oz+step);
  for(let v=0;v<W;v++)for(let u=0;u<W;u++){
   const x=x0+(i*sub+u)*fine,z=z0+(j*sub+v)*fine,base=baseHeight(x,z),r=sourceIndex.nearest(x,z,reach);
   let y=base;
   if(r){
    const road={d:r.d,y:r.y,station:r.segmentProgressMeters};
    const gx=Math.floor((x-x0)/step),gz=Math.floor((z-z0)/step);let edgeDistance=Infinity;for(let yy=gz-1;yy<=gz+1;yy++)for(let xx=gx-1;xx<=gx+1;xx++)if(!contains(xx,yy)){const bx=x0+xx*step,bz=z0+yy*step;edgeDistance=Math.min(edgeDistance,Math.hypot(Math.max(bx-x,0,x-bx-step),Math.max(bz-z,0,z-bz-step)));}
    let weight=(1-smooth(9,reach,road.d))*smooth(0,Math.min(step,30),edgeDistance);
    const foreign=foreignIndex.nearest(x,z,32);
    // Existing unrelated roads keep their original terrain contact. At the
    // declared gateway, a same-level shared shoulder may use the connector bed.
    const sharedGateway=road.station<25&&foreign&&Math.abs(foreign.y-road.y)<.8;
    if(foreign&&!sharedGateway)weight*=smooth(7,Math.max(14,Math.min(28,road.d+7)),foreign.d);
    const target=road.y-clearance;
    y=base+(target-base)*weight;
   }
   heights[v*W+u]=y;maxAdjustment=Math.max(maxAdjustment,Math.abs(y-base));
  }
  c.heights=heights;vertices+=W*W;
 }
 function heightAt(x,z){
  const fx=(x-x0)/step,fz=(z-z0)/step,i=Math.floor(fx),j=Math.floor(fz),c=cells.get(key(i,j));
  if(!c)return null;
  const sx=(fx-i)*sub,sz=(fz-j)*sub,u=Math.min(sub-1,Math.floor(sx)),v=Math.min(sub-1,Math.floor(sz)),a=sx-u,b=sz-v,k=v*W+u,H=c.heights;
  return a+b<=1?H[k]+(H[k+1]-H[k])*a+(H[k+W]-H[k])*b:H[k+W+1]+(H[k+W]-H[k+W+1])*(1-a)+(H[k+1]-H[k+W+1])*(1-b);
 }
 const near=(x,z,m=0)=>{if(x<bounds.x0-m||x>bounds.x1+m||z<bounds.z0-m||z>bounds.z1+m)return false;
  for(let j=Math.floor((z-m-z0)/step);j<=Math.floor((z+m-z0)/step);j++)for(let i=Math.floor((x-m-x0)/step);i<=Math.floor((x+m-x0)/step);i++)if(contains(i,j))return true;return false;};
 let missing=0,minGap=Infinity,maxGap=-Infinity;
 for(const p of source)for(const d of [-3.1,-2.2,0,2.2,3.1]){
  const y=heightAt(p.x-p.tz*d,p.z+p.tx*d);if(y===null){missing++;continue;}
  const gap=p.y+.12-y;minGap=Math.min(gap,minGap);maxGap=Math.max(gap,maxGap);
 }
 return {id:ALBULA_CONNECTOR_GROUND_ID,grid,sub,fine,W,cells,hole:{...bounds,contains},heightAt,near,
  audit:{synthetic:true,sourceId:ALBULA_CONNECTOR_GROUND_ID,cells:cells.size,vertices,missing,maxAdjustment,minGap,maxGap}};
}
export function mountAlbulaConnectorGround(THREE,root,material,coarseGeometry,plan){
 const {grid,sub,W,fine,cells}=plan,{x0,z0,step,nx}=grid;
 const chunks=new Map(),attrs=['color','aMix','aShade'];
 for(const cell of cells.values()){
  const k=key(Math.floor(cell.i/8),Math.floor(cell.j/8));if(!chunks.has(k))chunks.set(k,[]);chunks.get(k).push(cell);
 }
 const group=new THREE.Group();group.name='Authored Albula connector synthetic terrain owner';
 function attrAt(attribute,cell,u,v,n){
  const a=cell.j*(nx+1)+cell.i,b=a+nx+1,c=b+1,d=a+1,part=attribute.array;
  const read=k=>part[k*attribute.itemSize+n];
  return u+v<=1?read(a)+(read(d)-read(a))*u+(read(b)-read(a))*v:read(c)+(read(b)-read(c))*(1-u)+(read(d)-read(c))*(1-v);
 }
 for(const tile of chunks.values()){
  const N=tile.length*W*W,pos=new Float32Array(N*3),uv=new Float32Array(N*2),idx=new Uint32Array(tile.length*sub*sub*6),fields={};
  for(const name of attrs){const parent=coarseGeometry.getAttribute(name);fields[name]={parent,size:parent.itemSize,arr:new Float32Array(N*parent.itemSize)};}
  let n=0,q=0;
  for(const c of tile){const off=n;
   for(let j=0;j<W;j++)for(let i=0;i<W;i++,n++){const x=x0+(c.i*sub+i)*fine,z=z0+(c.j*sub+j)*fine,y=c.heights[j*W+i];pos.set([x,y,z],n*3);uv.set([x/4,z/4],n*2);
    for(const {parent,size,arr} of Object.values(fields))for(let k=0;k<size;k++)arr[n*size+k]=attrAt(parent,c,i/sub,j/sub,k);
    if(i<sub&&j<sub){const a=off+j*W+i;idx.set([a,a+W,a+1,a+W,a+W+1,a+1],q);q+=6;}
   }
  }
  const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.BufferAttribute(pos,3));geo.setAttribute('uv',new THREE.BufferAttribute(uv,2));for(const [name,{size,arr}] of Object.entries(fields))geo.setAttribute(name,new THREE.BufferAttribute(arr,size));geo.setIndex(new THREE.BufferAttribute(idx,1));geo.computeVertexNormals();geo.computeBoundingSphere();
  const mesh=new THREE.Mesh(geo,material);mesh.receiveShadow=true;mesh.userData.placementGround=true;mesh.name='Albula connector terrain cell mesh';group.add(mesh);
 }
 root.add(group);return group;
}

