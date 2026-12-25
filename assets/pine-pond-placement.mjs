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
  const nearby=[];
  for(let i=0;i<samples.length-1;i++){
    const p=samples[i],q=samples[i+1];
    if(!p||!q||!p.segmentId||p.segmentId!==q.segmentId||p.kind==='sand')continue;
    if(Math.min(p.x,q.x)>frame.x+650||Math.max(p.x,q.x)<frame.x-650||
       Math.min(p.z,q.z)>frame.z+650||Math.max(p.z,q.z)<frame.z-650)continue;
    nearby.push([p,q,p.kind==='trail'?6.5:9]);
  }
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
      const t=j*Math.PI/8,da=Math.cos(t)*a*1.2,db=Math.sin(t)*b*1.2;
      clear=landAt(x+tx*da+nx*db,z+tz*da+nz*db);
    }
    if(!clear)continue;
    for(const [p,q,margin] of nearby){
      if(Math.min(p.x,q.x)>x+radius||Math.max(p.x,q.x)<x-radius||
         Math.min(p.z,q.z)>z+radius||Math.max(p.z,q.z)<z-radius)continue;
      const scale=1.2+margin/Math.min(a,b);
      const project=r=>[((r.x-x)*tx+(r.z-z)*tz)/(a*scale),((r.x-x)*nx+(r.z-z)*nz)/(b*scale)];
      const u=project(p),v=project(q),dx=v[0]-u[0],dz=v[1]-u[1];
      const t=Math.max(0,Math.min(1,-(u[0]*dx+u[1]*dz)/(dx*dx+dz*dz||1)));
      if((u[0]+t*dx)**2+(u[1]+t*dz)**2<=1){clear=false;break;}
    }
    if(clear)return {...spec,x,z,tx,tz,nx,nz};
  }
  // Never excavate a road when no suitable dry basin is available.
  return null;
}
