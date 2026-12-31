// Sample the exact rendered ribbon triangles, not the road elevation. Forest
// roots cannot assume the outer sloping/ending ribbon is level with the road.
export function expeditionRibbonGround(geometry,cell=24,bounds=null){
 const p=geometry.attributes.position.array,ix=geometry.index.array,bins=new Map(),key=(x,z)=>x+':'+z;
 for(let t=0;t<ix.length;t+=3){const a=ix[t]*3,b=ix[t+1]*3,c=ix[t+2]*3;
  const x0=Math.floor(Math.min(p[a],p[b],p[c])/cell),x1=Math.floor(Math.max(p[a],p[b],p[c])/cell),z0=Math.floor(Math.min(p[a+2],p[b+2],p[c+2])/cell),z1=Math.floor(Math.max(p[a+2],p[b+2],p[c+2])/cell);
  if(bounds&&(x1*cell+cell<bounds.minX||x0*cell>bounds.maxX||z1*cell+cell<bounds.minZ||z0*cell>bounds.maxZ))continue;
  for(let z=z0;z<=z1;z++)for(let x=x0;x<=x1;x++){const k=key(x,z);if(!bins.has(k))bins.set(k,[]);bins.get(k).push(t);}
 }
 return (x,z)=>{let y;for(const t of bins.get(key(Math.floor(x/cell),Math.floor(z/cell)))??[]){const a=ix[t]*3,b=ix[t+1]*3,c=ix[t+2]*3,dx=x-p[a],dz=z-p[a+2],ux=p[b]-p[a],uz=p[b+2]-p[a+2],vx=p[c]-p[a],vz=p[c+2]-p[a+2],det=ux*vz-uz*vx;if(Math.abs(det)<1e-8)continue;const u=(dx*vz-dz*vx)/det,v=(ux*dz-uz*dx)/det;if(u<0||v<0||u+v>1)continue;const h=p[a+1]+u*(p[b+1]-p[a+1])+v*(p[c+1]-p[a+1]);if(Number.isFinite(h))y=y===undefined?h:Math.max(y,h);}return y;};
}

