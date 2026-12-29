import {COAST_DUNE_RESIDUAL_META as meta, COAST_DUNE_RESIDUAL_RLE as tiles} from './simulated-coast-dune-road-datum-source.mjs?v=1';
const smooth=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);};
const dune=c=>c===1||c===2||c===3;
export function createCoastDuneResidual(origin){
 if(!Array.isArray(origin)||origin.length!==2||!origin.every(Number.isFinite))return null;
 const cache=new Map(),side=200;
 const decode=key=>{if(cache.has(key))return cache.get(key);const data=tiles[key];if(!data)return null;const p=Uint8Array.from(atob(data),c=>c.charCodeAt(0)),a=new Uint8Array(side*side);let n=0;for(let i=0;i<p.length;i+=2){if(!p[i]||n+p[i]>a.length)throw Error('Invalid AHN residual '+key);a.fill(p[i+1],n,n+p[i]);n+=p[i];}if(n!==a.length)throw Error('Incomplete AHN residual '+key);cache.set(key,a);return a;};
 const cell=(gx,gn)=>{const e=(gx+.5)*5,n=(gn+.5)*5,E=Math.floor(e/1000)*1000,N=Math.floor(n/1000)*1000,a=decode(E+'_'+N);if(!a)return null;const v=a[Math.floor((N+1000-n)/5)*side+Math.floor((e-E)/5)];return v?(v-128)*meta.quantizationM:null;};
 const atRD=(e,n)=>{const gx=e/5-.5,gn=n/5-.5,i=Math.floor(gx),j=Math.floor(gn),u=gx-i,v=gn-j,a=[cell(i,j),cell(i+1,j),cell(i,j+1),cell(i+1,j+1)];return a.some(h=>h===null)?null:a[0]*(1-u)*(1-v)+a[1]*u*(1-v)+a[2]*(1-u)*v+a[3]*u*v;};
 return {atRD,at:(x,z)=>atRD(origin[0]+x,origin[1]-z),meta,roadDatum:true};
}
export function planCoastSourceDuneRelief({source,habitat,grid,sea,ground,nearest,cut,existingRelief,points}){
 if(!source||!habitat||!grid||!sea?.wet||!cut?.cells||!points?.length)return null;
 const {x0,z0,step,nx,nz}=grid,div=Math.ceil(step/7.5),fine=step/div,width=div+1,W=nx+1, eligible=new Set(),possible=new Set(),r=Math.ceil(310/step),stride=nx*div+1;
 // Only inspect route-near cells, not every distant world terrain tile.
 for(const p of points){const i=Math.floor((p.x-x0)/step),j=Math.floor((p.z-z0)/step);for(let b=Math.max(0,j-r);b<Math.min(nz,j+r+1);b++)for(let a=Math.max(0,i-r);a<Math.min(nx,i+r+1);a++)possible.add(b*nx+a);}
 for(const key of possible){const i=key%nx,j=Math.floor(key/nx),k=j*W+i,x=x0+i*step,z=z0+j*step;if(cut.cells.has(key)||existingRelief?.contains(i,j)||[k,k+1,k+W,k+W+1].some(v=>sea.wet[v]))continue;if(!nearest(x+step/2,z+step/2,300))continue;let count=0;for(const a of [.2,.5,.8])for(const b of [.2,.5,.8]){const xx=x+a*step,zz=z+b*step;if(dune(habitat.at(xx,zz))&&source.at(xx,zz)!==null)count++;}if(count>=2)eligible.add(key);}
 const values=new Map(),keyAt=(a,b)=>a<0||b<0||a>nx*div||b>nz*div?-1:b*stride+a,cellPresent=(i,j)=>i>=0&&j>=0&&i<nx&&j<nz&&eligible.has(j*nx+i);
 // Shared fine vertices across contiguous tiles. Only the OUTER union of
 // protected cells is tapered, never artificial grid-square seams.
 for(const key of eligible){const i=key%nx,j=Math.floor(key/nx);for(let b=0;b<=div;b++)for(let a=0;a<=div;a++){const gx=i*div+a,gz=j*div+b,k=keyAt(gx,gz);if(values.has(k))continue;const x=x0+gx*fine,z=z0+gz*fine,h=ground(x,z),road=nearest(x,z,330),d=road?.d??Infinity;let edge=36;const ci=Math.floor(gx/div),cj=Math.floor(gz/div);for(let jj=cj-1;jj<=cj+1;jj++)for(let ii=ci-1;ii<=ci+1;ii++)if(!cellPresent(ii,jj)){const xx=x0+ii*step,zz=z0+jj*step;edge=Math.min(edge,Math.hypot(Math.max(xx-x,0,x-xx-step),Math.max(zz-z,0,z-zz-step)));}let v=0;if(edge>0&&d>40&&h>1.3&&h<30&&[[0,0],[4,0],[-4,0],[0,4],[0,-4]].every(([dx,dz])=>dune(habitat.at(x+dx,z+dz)))){const s=source.at(x,z);if(s!==null&&(!source.roadDatum||Number.isFinite(road?.y))){const delta=source.roadDatum?Math.max(-10,Math.min(14,road.y+s-h)):s;v=Math.max(1-h,delta*smooth(0,36,edge)*smooth(40,82,d));}}values.set(k,{gx,gz,x,z,v,edge,d});}}
 const cap=.36*fine;
 for(let pass=0;pass<8;pass++)for(const p of values.values())for(const [dx,dz] of [[-1,0],[1,0],[0,-1],[0,1]]){const n=values.get(keyAt(p.gx+dx,p.gz+dz));if(!n)continue;if(p.v>0)p.v=Math.max(0,Math.min(p.v,n.v+cap));else if(p.v<0)p.v=Math.min(0,Math.max(p.v,n.v-cap));}
 let maxDiff=0;for(const p of values.values())for(const [dx,dz] of [[1,0],[0,1]]){const n=values.get(keyAt(p.gx+dx,p.gz+dz));if(n)maxDiff=Math.max(maxDiff,Math.abs(p.v-n.v));}const slopeScale=Math.min(1,cap/Math.max(1e-8,maxDiff));for(const p of values.values())p.v*=slopeScale;
 const cells=new Map();let changed=0,peak=0,min=0,minRoad=Infinity,positive=0,negative=0;for(const p of values.values()){if(Math.abs(p.v)>.001){changed++;minRoad=Math.min(minRoad,p.d);if(p.v>0)positive++;else negative++;peak=Math.max(peak,p.v);min=Math.min(min,p.v);}}
 for(const key of eligible){const i=key%nx,j=Math.floor(key/nx),delta=new Float32Array(width*width);let high=0;for(let b=0;b<=div;b++)for(let a=0;a<=div;a++){const v=values.get(keyAt(i*div+a,j*div+b)).v;delta[b*width+a]=v;high=Math.max(high,Math.abs(v));}if(high>0)cells.set(key,{i,j,x:x0+i*step,z:z0+j*step,delta});}
 if(!cells.size)return null;
 const heightAt=(x,z)=>{const i=Math.floor((x-x0)/step),j=Math.floor((z-z0)/step);if(i<0||j<0||i>=nx||j>=nz)return null;const c=cells.get(j*nx+i);if(!c)return null;// Global cell selection and local subtraction can round opposite ways at a shared edge.
 // Keep the local interpolation in its selected cell (exact shared edge), never a negative delta index.
 const fx=Math.max(0,Math.min(div,(x-c.x)/fine)),fz=Math.max(0,Math.min(div,(z-c.z)/fine)),a=Math.min(div-1,Math.floor(fx)),b=Math.min(div-1,Math.floor(fz)),u=fx-a,v=fz-b,k=b*width+a,h=c.delta;return ground(x,z)+(u+v<=1?h[k]+(h[k+1]-h[k])*u+(h[k+width]-h[k])*v:h[k+width+1]+(h[k+width]-h[k+width+1])*(1-u)+(h[k+1]-h[k+width+1])*(1-v));};
 return {cells,grid,div,fine,width,heightAt,ground,values,keyAt,contains:(i,j)=>cells.has(j*nx+i),stats:{cells:cells.size,changed,positive,negative,peak,min,minRoad,maxGrade:maxDiff*slopeScale/fine,slopeScale,sourceRelative:true,roadDatum:!!source.roadDatum,visualOnly:true}};
}
export function mountCoastSourceDuneRelief(THREE,terrain,material,base,plan){
 if(!plan)return null;const {grid,div,fine,width,values,keyAt}=plan,W=grid.nx+1,group=new THREE.Group(),batches=new Map(),attrs=base.attributes;group.name='AHN6 route-wide relative dune relief';terrain.add(group);
 for(const c of plan.cells.values()){const id=Math.floor(c.i/4)+':'+Math.floor(c.j/4);if(!batches.has(id))batches.set(id,[]);batches.get(id).push(c);}
 const hAt=(x,z)=>plan.heightAt(x,z)??plan.ground(x,z);
 for(const cells of batches.values()){const positions=[],uv=[],indices=[],fields=Object.fromEntries(['color','aMix','aShade','aSimSand','normal'].map(name=>[name,[]])),index=new Map();for(const c of cells){const idsLocal=[];for(let b=0;b<width;b++)for(let a=0;a<width;a++){const key=keyAt(c.i*div+a,c.j*div+b);if(index.has(key)){idsLocal.push(index.get(key));continue;}const k=b*width+a,u=a/div,v=b/div,x=c.x+a*fine,z=c.z+b*fine,at=c.j*W+c.i,ids=u+v<=1?[at,at+1,at+W]:[at+W+1,at+W,at+1],weights=u+v<=1?[1-u-v,u,v]:[u+v-1,1-u,1-v],idx=positions.length/3,vertex=values.get(key);index.set(key,idx);idsLocal.push(idx);positions.push(x,plan.ground(x,z)+c.delta[k],z);uv.push(x/4,z/4);for(const [name,out] of Object.entries(fields)){const src=attrs[name],size=src.itemSize,a0=[];for(let s=0;s<size;s++)a0.push(ids.reduce((sum,id,t)=>sum+src.array[id*size+s]*weights[t],0));if(name==='normal'){const old=new THREE.Vector3(...a0),next=new THREE.Vector3(hAt(x-fine,z)-hAt(x+fine,z),2*fine,hAt(x,z-fine)-hAt(x,z+fine));next.normalize();const blend=smooth(0,36,vertex.edge)*smooth(40,82,vertex.d);old.lerp(next,blend).normalize();out.push(...old.toArray());}else out.push(...a0);}}
 for(let b=0;b<div;b++)for(let a=0;a<div;a++){const k=b*width+a;indices.push(idsLocal[k],idsLocal[k+width],idsLocal[k+1],idsLocal[k+width],idsLocal[k+width+1],idsLocal[k+1]);}}
 const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));geo.setIndex(indices);for(const [name,out] of Object.entries(fields))geo.setAttribute(name,new THREE.Float32BufferAttribute(out,attrs[name].itemSize));geo.computeBoundingSphere();const mesh=new THREE.Mesh(geo,material);mesh.receiveShadow=true;group.add(mesh);}
 group.userData.visualOnly=true;group.userData.sourceRelative=true;return group;
}
