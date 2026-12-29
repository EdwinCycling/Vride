// Cross-sections are sampled more finely where a pavement meets a junction.
// End sections sink beneath the shoulder, so no raised triangle spans a fork.
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*t*(t*(t*6-15)+10);};
export function pavementWeight(buildingDistance,otherRoadDistance,endDistance){
  const frontage=smooth(0,1,clamp((8-buildingDistance)/3.5));
  const clear=smooth(3.9,8.2,otherRoadDistance);
  const end=smooth(0,2.6,endDistance);
  const t=Math.min(frontage,clear,end);
  // A rounded plan-view end, with height rising only after the cap is wide.
  return Math.sqrt(t*(2-t));
}

export function makePavementStrip(at,length,side,influence){
  const positions=[],uv=[],indices=[];
  function section(d){
    const p=at(clamp(d/length)),q=influence(p,side);
    return {p,d,w:pavementWeight(q.building,q.clearance,Math.min(d,length-d))};
  }
  const sections=[section(0)];
  function append(a,b,depth){
    if(depth>0&&(Math.abs(a.w-b.w)>.075||
      (a.w>0&&a.w<.999)||(b.w>0&&b.w<.999))){
      const mid=section((a.d+b.d)*.5);
      append(a,mid,depth-1);append(mid,b,depth-1);
    }else sections.push(b);
  }
  const n=Math.max(1,Math.ceil(length/1.35));
  for(let i=1;i<=n;i++)append(sections[sections.length-1],section(length*i/n),3);
  const cross=[[0,.14],[.075,.35],[1.62,.33],[1.81,.24],[2.08,-.16]];
  for(let i=0;i<sections.length;i++){
    const {p,w,d}=sections[i],rise=smooth(.03,.70,w);
    for(const [width,height] of cross){
      const offset=3.12+width*w,y=.14+(height-.14)*rise;
      positions.push(p.x+p.nx*side*offset,p.y+y,p.z+p.nz*side*offset);
      uv.push(d/2,offset/2);
    }
    if(!i||(!w&&!sections[i-1].w))continue;
    const a=(i-1)*cross.length,b=i*cross.length;
    for(let j=0;j<cross.length-1;j++){
      if(side>0)indices.push(a+j,b+j,a+j+1,a+j+1,b+j,b+j+1);
      else indices.push(a+j,a+j+1,b+j,a+j+1,b+j+1,b+j);
    }
  }
  return {positions,uv,indices};
}
