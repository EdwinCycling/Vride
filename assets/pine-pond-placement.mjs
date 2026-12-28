// Keep the decorative basin and its protected shore clear of every road, including
// neighbouring switchbacks that are far away in route distance.
export function placePinePond(frame, spec, samples, landAt = () => true) {
  if (!frame || !spec || !Array.isArray(samples)) return null;
  const {tx,tz}=frame, side=spec.side < 0 ? -1 : 1;
  const a=spec.radiusAlongMeters,b=spec.radiusAcrossMeters;
  if (![frame.x,frame.z,tx,tz,a,b,spec.offsetMeters].every(Number.isFinite)||a<=0||b<=0) return null;
  const nx=-tz*side,nz=tx*side;
  // The habitat protection extends to 1.2 times the visible basin. Expand
  // conservatively by the road width and a further four metres of verge.
  const radius=Math.max(a,b)*(1.2+9/Math.min(a,b));
  const nearby=[],cells=new Map(),overflow=[],cellSize=96;
  const bucket=v=>Math.floor(v/cellSize),cellKey=(x,z)=>`${x},${z}`;
  for(let i=0;i<samples.length-1;i++){
    const p=samples[i],q=samples[i+1];
    if(!p||!q||!p.segmentId||p.segmentId!==q.segmentId||p.kind==='sand')continue;
    const minX=Math.min(p.x,q.x),maxX=Math.max(p.x,q.x),minZ=Math.min(p.z,q.z),maxZ=Math.max(p.z,q.z);
    if(minX>frame.x+650||maxX<frame.x-650||minZ>frame.z+650||maxZ<frame.z-650)continue;
    const scale=1.2+(p.kind==='trail'?6.5:9)/Math.min(a,b),id=nearby.length;
    nearby.push({p,q,minX,maxX,minZ,maxZ,alongScale:a*scale,acrossScale:b*scale});
    const x0=bucket(minX),x1=bucket(maxX),z0=bucket(minZ),z1=bucket(maxZ);
    // Long/non-finite chords take the original direct path. Never make a global
    // allocation from a pathological endpoint; ordinary samples are local.
    if(![x0,x1,z0,z1].every(Number.isSafeInteger)||(x1-x0+1)*(z1-z0+1)>256){overflow.push(id);continue;}
    for(let z=z0;z<=z1;z++)for(let x=x0;x<=x1;x++){const k=cellKey(x,z);let list=cells.get(k);if(!list)cells.set(k,list=[]);list.push(id);}
  }
  const allNearby=nearby.map((_,i)=>i);
  function possibleRoads(x,z){
    // A conservative cell rectangle includes all chords whose bounds could
    // intersect the existing radius test. Retain the original candidate order.
    const x0=bucket(x-radius),x1=bucket(x+radius),z0=bucket(z-radius),z1=bucket(z+radius);
    if(![x0,x1,z0,z1].every(Number.isSafeInteger)||(x1-x0+1)*(z1-z0+1)>256)return allNearby;
    const ids=new Set(overflow);for(let zi=z0;zi<=z1;zi++)for(let xi=x0;xi<=x1;xi++)for(const id of cells.get(cellKey(xi,zi))??[])ids.add(id);
    return [...ids].sort((a,b)=>a-b);
  }
  const rim=Array.from({length:16},(_,j)=>{const t=j*Math.PI/8;return [Math.cos(t)*a*1.2,Math.sin(t)*b*1.2];});
  const candidates=[];
  for(let along=-360;along<=360;along+=12){
    for(let offset=spec.offsetMeters-48;offset<=spec.offsetMeters+360;offset+=12){
      candidates.push({along,offset,score:along*along+(offset-spec.offsetMeters)**2});
    }
  }
  candidates.sort((u,v)=>u.score-v.score||Math.abs(u.along)-Math.abs(v.along)||v.offset-u.offset);
  for(const {along,offset} of candidates){
    const x=frame.x+tx*along+nx*offset,z=frame.z+tz*along+nz*offset;
    if(!landAt(x,z))continue;
    let clear=true;
    for(let j=0;j<16&&clear;j++){
      const [da,db]=rim[j];
      clear=landAt(x+tx*da+nx*db,z+tz*da+nz*db);
    }
    if(!clear)continue;
    for(const id of possibleRoads(x,z)){
      const {p,q,minX,maxX,minZ,maxZ,alongScale,acrossScale}=nearby[id];
      if(minX>x+radius||maxX<x-radius||minZ>z+radius||maxZ<z-radius)continue;
      const ux=((p.x-x)*tx+(p.z-z)*tz)/alongScale,uz=((p.x-x)*nx+(p.z-z)*nz)/acrossScale;
      const vx=((q.x-x)*tx+(q.z-z)*tz)/alongScale,vz=((q.x-x)*nx+(q.z-z)*nz)/acrossScale,dx=vx-ux,dz=vz-uz;
      const t=Math.max(0,Math.min(1,-(ux*dx+uz*dz)/(dx*dx+dz*dz||1)));
      if((ux+t*dx)**2+(uz+t*dz)**2<=1){clear=false;break;}
    }
    if(clear)return {...spec,x,z,tx,tz,nx,nz};
  }
  // Never excavate a road when no suitable dry basin is available.
  return null;
}
