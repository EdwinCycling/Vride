// Lower only the terrain vertices that contribute to an actual road intrusion.
// The road and terrain are piecewise planar: every overlap-polygon corner must
// have sufficient vertical clearance, which guarantees the entire overlap does.
export const roadStripRows = (points, loop) => loop ? points.length+1 : points.length;
export function fitStandaloneRoadbed(heights, grid, size, points, rights, {loop=true, halfWidth=3.5, clearance=.075}={}) {
  const step=size/grid, origin=-size/2, width=grid+1;
  let changed=0, deepest=0;
  const toGrid=(p,n,d)=>[(p.x+n.x*d-origin)/step,(p.z+n.z*d-origin)/step,p.y];
  const clip=(poly,evalAt)=>{
    const out=[];
    for(let i=0;i<poly.length;i++) {
      const a=poly[i],b=poly[(i+1)%poly.length],aa=evalAt(a),bb=evalAt(b);
      if(aa>=0)out.push(a);
      if((aa>=0)!==(bb>=0)){const t=aa/(aa-bb);out.push(a.map((x,j)=>x+(b[j]-x)*t));}
    }
    return out;
  };
  const lower=(terrain,weights,roadY)=>{
    const old=weights.reduce((sum,w,i)=>sum+w*heights[terrain[i]],0);
    const delta=old-roadY+clearance;
    if(delta<1e-5)return;
    const denom=weights.reduce((sum,w)=>sum+w*w,0);
    if(!denom)return;
    changed++;deepest=Math.max(deepest,delta);
    for(let i=0;i<3;i++)if(weights[i]>0)heights[terrain[i]]-=delta*weights[i]/denom;
  };
  let a=toGrid(points[0],rights[0],-halfWidth),b=toGrid(points[0],rights[0],halfWidth);
  for(let n=1;n<roadStripRows(points,loop);n++){
    const i=n%points.length,c=toGrid(points[i],rights[i],-halfWidth),d=toGrid(points[i],rights[i],halfWidth);
    for(const tri of [[a,b,c],[b,d,c]]){
      const x0=Math.max(0,Math.floor(Math.min(...tri.map(v=>v[0])))),x1=Math.min(grid-1,Math.floor(Math.max(...tri.map(v=>v[0]))));
      const z0=Math.max(0,Math.floor(Math.min(...tri.map(v=>v[1])))),z1=Math.min(grid-1,Math.floor(Math.max(...tri.map(v=>v[1]))));
      for(let z=z0;z<=z1;z++)for(let x=x0;x<=x1;x++){
        let poly=clip(tri,v=>v[0]-x);poly=clip(poly,v=>x+1-v[0]);poly=clip(poly,v=>v[1]-z);poly=clip(poly,v=>z+1-v[1]);
        const t=z*width+x;
        for(const [u,v,y] of clip(poly,p=>1-(p[0]-x)-(p[1]-z)))lower([t,t+1,t+width],[1-(u-x)-(v-z),u-x,v-z],y);
        for(const [u,v,y] of clip(poly,p=>(p[0]-x)+(p[1]-z)-1))lower([t+width+1,t+width,t+1],[(u-x)+(v-z)-1,1-(u-x),1-(v-z)],y);
      }
    }
    a=c;b=d;
  }
  return {changed,deepest};
}
