// Continuous interpolation of surveyed background elevations. Grid coordinates run
// east and south. No-data cells stay empty and never invent a height.
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
function tangent(a,b,c){
  const l=b-a,r=c-b;
  return l*r<=0?0:Math.sign(l)*Math.min(Math.abs((c-a)*.5),3*Math.min(Math.abs(l),Math.abs(r)));
}
function cubic(a,b,c,d,t){
  const m=tangent(a,b,c),n=tangent(b,c,d),t2=t*t,t3=t2*t;
  return (2*t3-3*t2+1)*b+(t3-2*t2+t)*m+(-2*t3+3*t2)*c+(t3-t2)*n;
}
export function createLandscapeSampler(width,height,step,read){
  if(width<2||height<2||!(step>0))throw Error('Ongeldig landschapsraster');
  const at=(i,j)=>read(clamp(i,0,width-1),clamp(j,0,height-1));
  function slopes(i,j){
    const c=at(i,j);
    if(c===null)return [0,0];
    const l=at(i-1,j),r=at(i+1,j),n=at(i,j-1),s=at(i,j+1);
    const dx=l!==null&&r!==null&&i>0&&i<width-1?(r-l)/(2*step):
      r!==null&&i<width-1?(r-c)/step:l!==null&&i>0?(c-l)/step:0;
    const dz=n!==null&&s!==null&&j>0&&j<height-1?(s-n)/(2*step):
      s!==null&&j<height-1?(s-c)/step:n!==null&&j>0?(c-n)/step:0;
    return [dx,dz];
  }
  return function sample(x,z){
    x=clamp(x,0,width-1);z=clamp(z,0,height-1);
    if(Number.isInteger(x)&&Number.isInteger(z)){
      const h=at(x,z);if(h===null)return null;
      const [dx,dz]=slopes(x,z);return {height:h,dx,dz};
    }
    const i=Math.min(width-2,Math.floor(x)),j=Math.min(height-2,Math.floor(z)),u=x-i,v=z-j;
    const a=at(i,j),b=at(i+1,j),c=at(i,j+1),d=at(i+1,j+1);
    if([a,b,c,d].some(h=>h===null))return null;
    const row=r=>{
      const b=at(i,r),c=at(i+1,r);
      return cubic(at(i-1,r)??b,b,c,at(i+2,r)??c,u);
    };
    const middle=row(j),next=row(j+1);
    const h=cubic((at(i,j-1)===null||at(i+1,j-1)===null)?middle:row(j-1),
      middle,next,(at(i,j+2)===null||at(i+1,j+2)===null)?next:row(j+2),v);
    // Interpolated central differences give identical lighting at chunk borders.
    const [ax,az]=slopes(i,j),[bx,bz]=slopes(i+1,j),
      [cx,cz]=slopes(i,j+1),[dx,dz]=slopes(i+1,j+1);
    const mix=(a,b,t)=>a+(b-a)*t;
    return {height:h,dx:mix(mix(ax,bx,u),mix(cx,dx,u),v),
      dz:mix(mix(az,bz,u),mix(cz,dz,u),v)};
  };
}

// Earth curvature is only a visual correction well beyond the riding corridor.
export function landscapeCurvature(x,z,height,dx,dz){
  const u=x-8500,v=z+2500,r=Math.hypot(u,v),d=Math.max(0,r-35000);
  const grad=r?2*d/12742000/r:0;
  return {height:height-d*d/12742000,dx:dx-grad*u,dz:dz-grad*v};
}
