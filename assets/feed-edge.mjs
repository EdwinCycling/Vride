/** Sample a roadside handoff anchor on the rendered surface or at a narrow trail's verge. */
export function sampleFeedEdge(surface,ref,lane,groundAt) {
  const center=surface.sample(ref,0,{});
  if(!center||center.kind==='deck'||center.junctionProbe>0||center.windTurn||center.hillTurn||!Number.isFinite(lane))return null;
  if(center.kind==='sand'){
    const edge=surface.sample(ref,Math.sign(lane||1)*1.5,{});
    if(!edge)return null;
    const y=surface.heightAt(center,edge.x,edge.z,center.y);
    return Number.isFinite(y)?{...edge,y,laneAvailable:.3}:null;
  }
  if(center.kind==='trail'&&center.laneAvailable<1.3){
    const sign=Math.sign(lane||1), nx=-center.tz*sign,nz=center.tx*sign;
    // Find the actual triangle edge, including the varying trail width.
    let extent=0;
    for(let d=.1;d<=1.8;d+=.1){
      const h=surface.heightAt(center,center.x+nx*d,center.z+nz*d,center.y);
      if(!Number.isFinite(h))break;
      extent=d;
    }
    if(extent<.3||typeof groundAt!=='function')return null;
    const d=extent+.25,x=center.x+nx*d,z=center.z+nz*d,y=groundAt(x,z);
    if(!Number.isFinite(y)||Math.abs(y-center.y)>1.35)return null;
    for(const [dx,dz] of [[.12,0],[-.12,0],[0,.12],[0,-.12]]){
      const h=groundAt(x+dx,z+dz);
      if(!Number.isFinite(h)||Math.abs(h-y)>.18)return null;
    }
    return {...center,x,y,z,lane:sign*d,laneAvailable:.3};
  }
  const edge=surface.sample(ref,lane,{});
  return edge&&edge.kind!=='deck'&&Number.isFinite(edge.laneAvailable)&&edge.laneAvailable>=0&&edge.laneAvailable<=.55?edge:null;
}
