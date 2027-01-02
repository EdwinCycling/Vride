const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));

// Points carry physical chainage, RD-local XY, observed ground height,
// measured lateral widths, source-parameter derivatives and source chainage.
export function createMatrixModel(data){
  if(data.schema!=='vride.limburg-ride.v1'||data.points.length<2)throw Error('Ongeldige Limburg-route');
  const p=data.points,length=p.at(-1)[0],grid=new Map(),cell=60;
  for(let i=0;i<p.length-1;i++){
    const a=p[i],b=p[i+1];
    for(let x=Math.floor(Math.min(a[1],b[1])/cell);x<=Math.floor(Math.max(a[1],b[1])/cell);x++)
      for(let z=Math.floor(Math.min(-a[2],-b[2])/cell);z<=Math.floor(Math.max(-a[2],-b[2])/cell);z++){
        const key=x+','+z;if(!grid.has(key))grid.set(key,[]);grid.get(key).push(i);
      }
  }
  function bracket(s){
    s=clamp(Number(s)||0,0,length);
    let a=0,b=p.length-1;
    while(b-a>1){const m=(a+b)>>1;if(p[m][0]<=s)a=m;else b=m;}
    return {a,b,s};
  }
  function position(s){
    const bracketed=bracket(s),{a,b}=bracketed;s=bracketed.s;
    const u=p[a],v=p[b],span=v[0]-u[0],baseSpan=v[8]-u[8],t=(s-u[0])/span;
    const curve=k=>(2*t**3-3*t*t+1)*u[k]+(t**3-2*t*t+t)*baseSpan*u[k+5]
      +(-2*t**3+3*t*t)*v[k]+(t**3-t*t)*baseSpan*v[k+5];
    const deriv=k=>((6*t*t-6*t)*u[k]+(3*t*t-4*t+1)*baseSpan*u[k+5]
      +(-6*t*t+6*t)*v[k]+(3*t*t-2*t)*baseSpan*v[k+5])/span;
    const dx=deriv(1),dn=deriv(2),n=Math.hypot(dx,dn)||1;
    const mix=k=>u[k]+(v[k]-u[k])*t;
    return {x:curve(1),z:-curve(2),y:mix(3),tx:dx/n,tz:-dn/n,
      negativeWidth:mix(4),positiveWidth:mix(5),source:s};
  }
  function frameAt(s){
    const f=position(s);
    return {...f,yaw:Math.atan2(f.tx,f.tz),halfWidth:Math.max(f.negativeWidth,f.positiveWidth),
      segmentId:'agr-heiweg-bemelerberg'};
  }
  function nearest(x,z,radius=100){
    let best=Infinity,index=-1,fraction=0;const seen=new Set(),r=Math.ceil(radius/cell);
    const ix=Math.floor(x/cell),iz=Math.floor(z/cell);
    for(let i=ix-r;i<=ix+r;i++)for(let j=iz-r;j<=iz+r;j++)for(const n of grid.get(i+','+j)??[]){
      if(seen.has(n))continue;seen.add(n);
      const a=p[n],b=p[n+1],dx=b[1]-a[1],dz=a[2]-b[2];
      const t=clamp(((x-a[1])*dx+(z+a[2])*dz)/(dx*dx+dz*dz||1),0,1);
      const d=(x-a[1]-t*dx)**2+(z+a[2]-t*dz)**2;
      if(d<best){best=d;index=n;fraction=t;}
    }
    if(index<0||best>radius*radius)return null;
    const a=p[index],b=p[index+1],station=a[0]+fraction*(b[0]-a[0]);
    return {distance:Math.sqrt(best),station,index,fraction};
  }
  function roadDistance(x,z,limit=100){
    const near=nearest(x,z,limit);if(!near)return limit;
    const f=position(near.station),side=(x-f.x)*f.tz-(z-f.z)*f.tx;
    return Math.max(0,near.distance-(side<0?f.negativeWidth:f.positiveWidth));
  }
  return {length,position,frameAt,nearest,roadDistance,bracket,stations:p.map(q=>q[0])};
}
